import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { privacyPage } from '../../../app/src/core/sharing/link';
import type { SharedRun } from '../../../app/src/core/sharing/payload';
import { Frame, HOME } from './Frame';
import { openRun } from './openRun';
import { Run } from './Run';

type State = { status: 'loading' | 'unavailable' | 'failed' } | { status: 'shown'; run: SharedRun };

function About({ open, shared }: { open: boolean; shared: boolean }) {
  const { t } = useTranslation();
  return (
    <details className="about" open={open}>
      <summary>
        <span>
          <b>{t('about.title')}</b>
          <u className="small">{t('about.open')}</u>
        </span>
      </summary>
      <div className="about__text">
        <p>{t('about.text')}</p>
        {shared && <p className="muted">{t('about.shared')}</p>}
        <a className="btn btn--primary" href={HOME}>{t('about.get')}</a>
      </div>
    </details>
  );
}

export function App() {
  const { t, i18n } = useTranslation();
  const [hash, setHash] = useState(location.hash);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    // Opening another link in the same tab changes only this part, without loading the page again.
    const change = () => setHash(location.hash);
    addEventListener('hashchange', change);
    return () => removeEventListener('hashchange', change);
  }, []);

  useEffect(() => {
    let current = true;
    setState({ status: 'loading' });
    openRun(hash).then(
      (run) => current && setState(run ? { status: 'shown', run } : { status: 'unavailable' }),
      () => current && setState({ status: 'failed' }),
    );
    return () => { current = false; };
  }, [hash, attempt]);

  const unavailable = state.status === 'unavailable';
  const about = <About key={String(unavailable)} open={unavailable} shared={!unavailable} />;
  return (
    <Frame>
      {!unavailable && about}
      <main className="share__main">
        {state.status === 'loading' && <p role="status">{t('run.loading')}</p>}
        {state.status === 'shown' && <Run run={state.run} />}
        {unavailable && (
          <>
            <h2 className="title title--section">{t('unavailable.title')}</h2>
            <p>{t('unavailable.text')}</p>
          </>
        )}
        {state.status === 'failed' && (
          <>
            <div className="card error" role="alert"><p>{t('failed.text')}</p></div>
            <button type="button" className="btn btn--secondary" onClick={() => setAttempt(attempt + 1)}>{t('failed.retry')}</button>
          </>
        )}
      </main>
      {unavailable && about}
      <footer className="small muted">
        <a href={privacyPage(i18n.language)}>{t('footer.privacy')}</a> · <a href={HOME}>{t('footer.home')}</a>
      </footer>
    </Frame>
  );
}
