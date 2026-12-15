import { SUPPORTED_CURRENCIES, type AppSettings } from '../../shared/settings';
import styles from './SettingsPanel.module.css';

interface SettingsPanelProps {
  settings: AppSettings;
  onChange: (key: keyof AppSettings, value: string | boolean) => void;
  onExportBackup: () => void;
  onExportJson: () => void;
  onImportJson: () => void;
  dataMessage: string | null;
  disabled: boolean;
}

export default function SettingsPanel({
  settings,
  onChange,
  onExportBackup,
  onExportJson,
  onImportJson,
  dataMessage,
  disabled,
}: SettingsPanelProps) {
  return (
    <section className={styles.panel} aria-label="Settings">
      <h2 className={styles.title}>Settings</h2>
      <div className={styles.grid}>
        <label className={styles.field} htmlFor="settings-theme">
          <span>Theme</span>
          <select
            id="settings-theme"
            value={settings.theme}
            disabled={disabled}
            onChange={(e) => onChange('theme', e.target.value)}
          >
            <option value="dark">Dark</option>
            <option value="light">Light</option>
          </select>
        </label>
        <label className={styles.field} htmlFor="settings-country">
          <span>Country preference</span>
          <input
            id="settings-country"
            type="text"
            maxLength={2}
            placeholder="US"
            value={settings.country}
            disabled={disabled}
            onChange={(e) => {
              const value = e.target.value.toUpperCase().replace(/[^A-Z]/g, '');
              onChange('country', value);
            }}
          />
        </label>
        <label className={styles.field} htmlFor="settings-currency">
          <span>Currency</span>
          <select
            id="settings-currency"
            value={settings.currency}
            disabled={disabled}
            onChange={(e) => onChange('currency', e.target.value)}
          >
            {SUPPORTED_CURRENCIES.map((currency) => (
              <option key={currency} value={currency}>
                {currency}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field} htmlFor="settings-frequency">
          <span>Scraper frequency</span>
          <select
            id="settings-frequency"
            value={settings.scraperFrequency}
            disabled={disabled}
            onChange={(e) => onChange('scraperFrequency', e.target.value)}
          >
            <option value="manual">Manual refresh only</option>
            <option value="hourly">Hourly</option>
            <option value="daily">Daily</option>
          </select>
        </label>
      </div>
      <label className={styles.checkboxField}>
        <input
          type="checkbox"
          checked={settings.notificationsEnabled}
          disabled={disabled}
          onChange={(e) => onChange('notificationsEnabled', e.target.checked)}
        />
        <span>Notifications (new scored finds + expiries within 7 days)</span>
      </label>
      <p className={styles.note}>
        Hourly/Daily refresh automatically while Money OS is open; manual refresh always works.
      </p>
      <div className={styles.dataActions}>
        <button
          type="button"
          className={styles.dataButton}
          onClick={onExportBackup}
          disabled={disabled}
        >
          Backup database…
        </button>
        <button
          type="button"
          className={styles.dataButton}
          onClick={onExportJson}
          disabled={disabled}
        >
          Export JSON…
        </button>
        <button
          type="button"
          className={styles.dataButton}
          onClick={onImportJson}
          disabled={disabled}
        >
          Import JSON…
        </button>
      </div>
      {dataMessage ? (
        <p role="status" className={styles.dataMessage}>
          {dataMessage}
        </p>
      ) : null}
    </section>
  );
}
