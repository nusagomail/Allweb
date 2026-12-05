<script lang="ts">
  /**
   * Kalkulator cicilan (island `client:visible`, ADR 0026). Server merender hasil dari nilai
   * awal, jadi tanpa JavaScript pun pengunjung melihat contoh perhitungan. Semua hitungan di
   * browser; tidak ada data yang dikirim.
   */
  import { untrack } from 'svelte';

  import { calculateLoan, tenorOptions, type Currency, type LoanMethod } from './loan-math';

  export interface LoanLabels {
    amount: string;
    tenor: string;
    months: string;
    rate: string;
    rateFixed: string;
    monthly: string;
    totalInterest: string;
    totalPayment: string;
    methodAnnuity: string;
    methodFlat: string;
    invalid: string;
    disclaimer: string;
  }

  interface Props {
    id: string;
    locale: string;
    currency: Currency;
    method: LoanMethod;
    annualRate: number;
    rateEditable: boolean;
    minAmount: number;
    maxAmount: number;
    defaultAmount: number;
    maxTenorMonths: number;
    defaultTenorMonths: number;
    note?: string | undefined;
    labels: LoanLabels;
  }

  const p: Props = $props();

  const start = untrack(() => ({
    amount: p.defaultAmount,
    months: Math.min(p.defaultTenorMonths, p.maxTenorMonths),
    rate: p.annualRate,
  }));
  let amount = $state(start.amount);
  let months = $state(start.months);
  let rate = $state(start.rate);

  const tenors = $derived(tenorOptions(p.maxTenorMonths, p.defaultTenorMonths));
  const step = $derived(p.maxAmount - p.minAmount >= 10_000_000 ? 500_000 : 1);
  const inRange = $derived(amount >= p.minAmount && amount <= p.maxAmount);
  const result = $derived(
    inRange
      ? calculateLoan({
          principal: amount,
          annualRate: p.rateEditable ? rate : p.annualRate,
          months,
          method: p.method,
          currency: p.currency,
        })
      : null,
  );
  const money = $derived(
    new Intl.NumberFormat(p.locale === 'id' ? 'id-ID' : 'en-US', {
      style: 'currency',
      currency: p.currency,
      maximumFractionDigits: p.currency === 'IDR' ? 0 : 2,
    }),
  );
  const plain = $derived(new Intl.NumberFormat(p.locale === 'id' ? 'id-ID' : 'en-US'));
  const fill = (template: string, values: Record<string, string>) =>
    template.replace(/\{(\w+)\}/g, (m: string, k: string) => values[k] ?? m);
  const invalidText = $derived(
    fill(p.labels.invalid, {
      min: money.format(p.minAmount),
      max: money.format(p.maxAmount),
    }),
  );
  const methodText = $derived(p.method === 'flat' ? p.labels.methodFlat : p.labels.methodAnnuity);
</script>

<form class="loan" data-testid="loan-calculator" onsubmit={(e) => e.preventDefault()}>
  <div class="inputs">
    <div class="field">
      <label for={`${p.id}-amount`}>{p.labels.amount}</label>
      <input
        id={`${p.id}-amount`}
        type="number"
        inputmode="numeric"
        min={p.minAmount}
        max={p.maxAmount}
        step="1"
        bind:value={amount}
        aria-describedby={`${p.id}-range`}
        aria-invalid={!inRange}
      />
      <input
        class="slider"
        type="range"
        min={p.minAmount}
        max={p.maxAmount}
        {step}
        bind:value={amount}
        aria-label={p.labels.amount}
        aria-valuetext={money.format(amount)}
      />
      <small id={`${p.id}-range`} class="hint">
        <strong class="echo" data-testid="loan-amount-text">{money.format(amount || 0)}</strong>
        <span>{money.format(p.minAmount)} – {money.format(p.maxAmount)}</span>
      </small>
    </div>

    <div class="field">
      <label for={`${p.id}-tenor`}>{p.labels.tenor}</label>
      <select id={`${p.id}-tenor`} bind:value={months}>
        {#each tenors as m (m)}
          <option value={m}>{fill(p.labels.months, { n: plain.format(m) })}</option>
        {/each}
      </select>
    </div>

    <div class="field">
      {#if p.rateEditable}
        <label for={`${p.id}-rate`}>{p.labels.rate}</label>
        <input
          id={`${p.id}-rate`}
          type="number"
          inputmode="decimal"
          min="0"
          max="100"
          step="0.01"
          bind:value={rate}
        />
      {:else}
        <span class="label">{p.labels.rate}</span>
        <span class="fixed">{plain.format(p.annualRate)}% · {p.labels.rateFixed}</span>
      {/if}
      <small class="hint">{methodText}</small>
    </div>
  </div>

  <div class="result" aria-live="polite" data-testid="loan-result">
    {#if result}
      <p class="monthly">
        <span class="label">{p.labels.monthly}</span>
        <!-- Bukan <output>: perannya "status" ganda dengan pesan form lain; wadah ini sudah aria-live. -->
        <strong class="amount" data-testid="loan-monthly">{money.format(result.monthly)}</strong>
      </p>
      <dl>
        <div>
          <dt>{p.labels.totalInterest}</dt>
          <dd>{money.format(result.totalInterest)}</dd>
        </div>
        <div>
          <dt>{p.labels.totalPayment}</dt>
          <dd>{money.format(result.totalPayment)}</dd>
        </div>
      </dl>
    {:else}
      <p class="error" role="alert">{invalidText}</p>
    {/if}
    <p class="note">{p.note ?? p.labels.disclaimer}</p>
  </div>
</form>

<style>
  .loan {
    display: grid;
    gap: 1.5rem;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
    padding: clamp(1rem, 3vw, 1.75rem);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-bg);
  }
  .inputs {
    display: grid;
    gap: 1.25rem;
    align-content: start;
  }
  .field {
    display: grid;
    gap: 0.375rem;
  }
  label,
  .label {
    font-weight: 600;
  }
  input[type='number'],
  select {
    font: inherit;
    width: 100%;
    min-height: 2.75rem;
    padding: 0.5rem 0.75rem;
    color: var(--color-text);
    background: var(--color-bg);
    border: 1px solid var(--color-muted);
    border-radius: var(--radius);
    font-variant-numeric: tabular-nums;
  }
  input[aria-invalid='true'] {
    border-width: 2px;
  }
  .slider {
    width: 100%;
    min-height: 2rem;
    accent-color: var(--color-primary);
  }
  .hint,
  .note,
  dt {
    color: var(--color-muted);
  }
  .hint {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0.25rem 1rem;
    font-size: 0.875rem;
  }
  .echo {
    color: var(--color-text);
    font-variant-numeric: tabular-nums;
  }
  .fixed {
    font-variant-numeric: tabular-nums;
  }
  .result {
    display: grid;
    gap: 1rem;
    align-content: start;
    padding: 1.25rem;
    border-radius: var(--radius);
    background: var(--color-surface);
  }
  .monthly {
    display: grid;
    gap: 0.25rem;
    margin: 0;
  }
  .amount {
    font-size: clamp(1.75rem, 5vw, 2.5rem);
    font-weight: 700;
    line-height: 1.1;
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
  dl {
    display: grid;
    gap: 0.75rem;
    margin: 0;
    padding-top: 1rem;
    border-top: 1px solid var(--color-border);
  }
  dl div {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0.25rem 1rem;
  }
  dd {
    margin: 0;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .error {
    margin: 0;
    font-weight: 600;
  }
  .note {
    margin: 0;
    font-size: 0.875rem;
  }
</style>
