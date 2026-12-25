import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Results } from './components/Results';
import { analyzeFile, type FileAnalysis } from './lib/analyzeFile';
import { AnalyzeError, type ErrorCode } from './lib/errors';

type State =
  | { status: 'empty' }
  | { status: 'busy'; file: string }
  | { status: 'error'; code: ErrorCode }
  | { status: 'done'; result: FileAnalysis };

type Theme = 'dark' | 'light';

function storedTheme(): Theme {
  try {
    return localStorage.getItem('draf-theme') === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function App() {
  const { t, i18n } = useTranslation();
  const [theme, setTheme] = useState<Theme>(storedTheme);
  const [state, setState] = useState<State>({ status: 'empty' });
  const input = useRef<HTMLInputElement>(null);
  /** Counts the chosen files, so that only the last one is shown. */
  const latest = useRef(0);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('draf-theme', theme);
    } catch {
      // Storage blocked: the choice lasts for this visit only.
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = i18n.language;
  }, [i18n.language]);

  async function open(file: File) {
    const turn = ++latest.current;
    const show = (next: State) => {
      if (turn === latest.current) setState(next);
    };
    show({ status: 'busy', file: file.name });
    // The analysis blocks the page: let the browser show the message first.
    await new Promise((resolve) => setTimeout(resolve, 50));
    if (turn !== latest.current) return;
    try {
      show({ status: 'done', result: await analyzeFile(file) });
    } catch (error) {
      show({ status: 'error', code: error instanceof AnalyzeError ? error.code : 'unknown' });
    }
  }

  return (
    <div className="page">
      <header className="header">
        <span className="wordmark">
          <span className="wordmark__text">{t('app.name')}</span>
          <span className="wordmark__bar" aria-hidden="true" />
        </span>
        <button type="button" className="btn btn--secondary" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
          {t(theme === 'dark' ? 'theme.toLight' : 'theme.toDark')}
        </button>
      </header>
      <main>
        <h1 className="title title--page">{t('page.title')}</h1>
        <p className="intro">{t('page.intro')}</p>
        <div className="upload">
          <input
            ref={input}
            type="file"
            hidden
            aria-label={t('upload.label')}
            accept=".gpx,application/gpx+xml,application/octet-stream,application/xml,text/xml"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void open(file);
            }}
          />
          <button
            type="button"
            className={`btn ${state.status === 'done' ? 'btn--secondary' : 'btn--primary'}`}
            onClick={() => input.current?.click()}
          >
            {t(state.status === 'done' ? 'upload.another' : 'upload.choose')}
          </button>
          <span className="muted small">{t('upload.hint')}</span>
        </div>
        <p role="status" className="status">
          {state.status === 'busy' ? t('upload.busy', { file: state.file }) : ''}
        </p>
        {state.status === 'error' && (
          <div className="card card--error" role="alert">
            <h2 className="label">{t('errors.title')}</h2>
            <p>{t(`errors.${state.code}`)}</p>
          </div>
        )}
        {state.status === 'empty' && (
          <div className="card">
            <h2 className="title title--card">{t('empty.title')}</h2>
            <p className="muted">{t('empty.body')}</p>
          </div>
        )}
        {state.status === 'done' && <Results result={state.result} />}
      </main>
    </div>
  );
}
