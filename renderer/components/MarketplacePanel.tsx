import { useState, type FormEvent } from 'react';
import type {
  CreateMarketplaceItemPayload,
  UpdateMarketplacePricesPayload,
} from '../../shared/ipc';
import {
  PLATFORM_FEES,
  computeFlip,
  type MarketplaceItem,
  type MarketplacePlatform,
  type MarketplaceStatus,
} from '../../shared/marketplace';
import { formatMoneyAmount } from '../lib/format';
import styles from './MarketplacePanel.module.css';

interface MarketplacePanelProps {
  items: MarketplaceItem[];
  currency: string;
  disabled: boolean;
  onCreate: (input: CreateMarketplaceItemPayload) => void;
  onUpdateStatus: (id: string, status: MarketplaceStatus) => void;
  onUpdatePrices: (id: string, patch: UpdateMarketplacePricesPayload) => void;
  onDelete: (id: string) => void;
  onImportComps: () => void;
  importMessage: string | null;
}

const PLATFORMS = Object.keys(PLATFORM_FEES) as MarketplacePlatform[];
const STATUSES: MarketplaceStatus[] = ['watching', 'bought', 'passed', 'sold'];

function parseOptionalMoney(value: string): number | undefined {
  if (value.trim() === '') {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

function MarketplaceRow({
  item,
  currency,
  disabled,
  onUpdateStatus,
  onUpdatePrices,
  onDelete,
}: {
  item: MarketplaceItem;
  currency: string;
  disabled: boolean;
  onUpdateStatus: (id: string, status: MarketplaceStatus) => void;
  onUpdatePrices: (id: string, patch: UpdateMarketplacePricesPayload) => void;
  onDelete: (id: string) => void;
}) {
  const [asking, setAsking] = useState(String(item.askingPrice));
  const [market, setMarket] = useState(item.marketPrice === null ? '' : String(item.marketPrice));
  const estimate =
    item.marketPrice === null
      ? null
      : computeFlip({
          askingPrice: item.askingPrice,
          marketPrice: item.marketPrice,
          buyShipping: item.buyShipping,
          sellShipping: item.sellShipping,
          otherCosts: item.otherCosts,
          feePercent: item.feePercent,
          fixedFee: item.fixedFee,
          minFee: PLATFORM_FEES[item.platform].minFee,
        });

  return (
    <li className={styles.row}>
      <div className={styles.rowMain}>
        <strong>
          {item.url ? (
            <a href={item.url} target="_blank" rel="noreferrer">
              {item.title}
            </a>
          ) : (
            item.title
          )}
        </strong>
        <span className={styles.pill}>{PLATFORM_FEES[item.platform].label}</span>
        <span className={styles.pill}>{item.status}</span>
        {estimate ? (
          <span
            className={`${styles.pill} ${estimate.netProfit >= 0 ? styles.profitGood : styles.profitBad}`}
          >
            Net {formatMoneyAmount(estimate.netProfit, currency)}
          </span>
        ) : null}
      </div>
      <p className={styles.meta}>
        Ask {formatMoneyAmount(item.askingPrice, currency)}
        {item.marketPrice !== null
          ? ` · Market est. ${formatMoneyAmount(item.marketPrice, currency)} · fees ${formatMoneyAmount(estimate?.platformFee ?? 0, currency)} · breakeven ${estimate?.breakevenMarketPrice === null ? '—' : formatMoneyAmount(estimate?.breakevenMarketPrice ?? 0, currency)}`
          : ' · add a market estimate to see profit'}
        {item.expiresAt ? ` · expires ${item.expiresAt.slice(0, 10)}` : ''}
      </p>
      <label className={styles.inlineField}>
        <span>Asking $</span>
        <input
          type="number"
          min="0"
          step="0.01"
          value={asking}
          disabled={disabled}
          onChange={(e) => setAsking(e.target.value)}
        />
      </label>
      <label className={styles.inlineField}>
        <span>Market $</span>
        <input
          type="number"
          min="0"
          step="0.01"
          value={market}
          disabled={disabled}
          onChange={(e) => setMarket(e.target.value)}
        />
      </label>
      <button
        type="button"
        className={styles.smallButton}
        disabled={disabled}
        onClick={() => {
          const askingValue = parseOptionalMoney(asking);
          if (askingValue !== undefined) {
            onUpdatePrices(item.id, {
              askingPrice: askingValue,
              marketPrice: market.trim() === '' ? null : (parseOptionalMoney(market) ?? null),
            });
          }
        }}
      >
        Save prices
      </button>
      <label className={styles.inlineField}>
        <span>Status</span>
        <select
          value={item.status}
          disabled={disabled}
          onChange={(e) => onUpdateStatus(item.id, e.target.value as MarketplaceStatus)}
        >
          {STATUSES.map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className={styles.smallButton}
        disabled={disabled}
        onClick={() => onDelete(item.id)}
      >
        Delete
      </button>
    </li>
  );
}

export default function MarketplacePanel({
  items,
  currency,
  disabled,
  onCreate,
  onUpdateStatus,
  onUpdatePrices,
  onDelete,
  onImportComps,
  importMessage,
}: MarketplacePanelProps) {
  const [title, setTitle] = useState('');
  const [platform, setPlatform] = useState<MarketplacePlatform>('ebay');
  const [url, setUrl] = useState('');
  const [asking, setAsking] = useState('');
  const [market, setMarket] = useState('');
  const [buyShipping, setBuyShipping] = useState('');
  const [sellShipping, setSellShipping] = useState('');
  const [expiresAt, setExpiresAt] = useState('');

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    const askingValue = parseOptionalMoney(asking);
    if (title.trim() === '' || askingValue === undefined) {
      return;
    }
    onCreate({
      title: title.trim(),
      platform,
      url: url.trim(),
      askingPrice: askingValue,
      marketPrice: market.trim() === '' ? null : (parseOptionalMoney(market) ?? null),
      buyShipping: parseOptionalMoney(buyShipping),
      sellShipping: parseOptionalMoney(sellShipping),
      expiresAt: expiresAt === '' ? null : expiresAt,
    });
    setTitle('');
    setUrl('');
    setAsking('');
    setMarket('');
    setBuyShipping('');
    setSellShipping('');
    setExpiresAt('');
  }

  return (
    <section className={styles.panel} aria-label="Marketplace watchlist">
      <h2 className={styles.title}>Marketplace watchlist</h2>
      <p className={styles.note}>
        Money OS never scrapes marketplaces — add listings you find, estimate resale from sold comps
        you trust, and open the official listing to act yourself.
      </p>
      <form className={styles.form} onSubmit={handleSubmit}>
        <label className={styles.field}>
          <span>Listing title</span>
          <input
            value={title}
            disabled={disabled}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </label>
        <label className={styles.field}>
          <span>Platform</span>
          <select
            value={platform}
            disabled={disabled}
            onChange={(e) => setPlatform(e.target.value as MarketplacePlatform)}
          >
            {PLATFORMS.map((value) => (
              <option key={value} value={value}>
                {PLATFORM_FEES[value].label}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          <span>Listing URL (https)</span>
          <input value={url} disabled={disabled} onChange={(e) => setUrl(e.target.value)} />
        </label>
        <label className={styles.field}>
          <span>Asking price ($)</span>
          <input
            type="number"
            min="0"
            step="0.01"
            value={asking}
            disabled={disabled}
            onChange={(e) => setAsking(e.target.value)}
            required
          />
        </label>
        <label className={styles.field}>
          <span>Market estimate ($)</span>
          <input
            type="number"
            min="0"
            step="0.01"
            value={market}
            disabled={disabled}
            onChange={(e) => setMarket(e.target.value)}
          />
        </label>
        <label className={styles.field}>
          <span>Buy shipping ($)</span>
          <input
            type="number"
            min="0"
            step="0.01"
            value={buyShipping}
            disabled={disabled}
            onChange={(e) => setBuyShipping(e.target.value)}
          />
        </label>
        <label className={styles.field}>
          <span>Sell shipping ($)</span>
          <input
            type="number"
            min="0"
            step="0.01"
            value={sellShipping}
            disabled={disabled}
            onChange={(e) => setSellShipping(e.target.value)}
          />
        </label>
        <label className={styles.field}>
          <span>Expires</span>
          <input
            type="date"
            value={expiresAt}
            disabled={disabled}
            onChange={(e) => setExpiresAt(e.target.value)}
          />
        </label>
        <button type="submit" className={styles.addButton} disabled={disabled}>
          Add watch
        </button>
        <button
          type="button"
          className={styles.addButton}
          disabled={disabled}
          onClick={onImportComps}
        >
          Import sold comps CSV…
        </button>
      </form>
      {importMessage ? (
        <p role="status" className={styles.note}>
          {importMessage}
        </p>
      ) : null}
      <p className={styles.note}>
        Estimates update from comps you exported yourself (≥2 similar sold items set the median).
      </p>

      {items.length === 0 ? (
        <p className={styles.empty}>No watched listings yet.</p>
      ) : (
        <ul className={styles.list}>
          {items.map((item) => (
            <MarketplaceRow
              key={`${item.id}:${item.updatedAt}`}
              item={item}
              currency={currency}
              disabled={disabled}
              onUpdateStatus={onUpdateStatus}
              onUpdatePrices={onUpdatePrices}
              onDelete={onDelete}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
