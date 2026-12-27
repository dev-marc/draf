import { Trans, useTranslation } from 'react-i18next';
import { Frame } from './Frame';

const MAIL = 'marcmathijssen+draf@gmail.com';
const SECURITY = 'https://github.com/dev-marc/draf/security';
const TOPICS = ['stored', 'duration', 'backup', 'backupDuration', 'addresses', 'others', 'unused'] as const;

export function PrivacyPage() {
  const { t } = useTranslation();
  return (
    <Frame className="privacy">
      <main>
        <h2 className="title title--section">{t('privacy.title')}</h2>
        <p>{t('privacy.intro')}</p>
        {TOPICS.map((topic) => (
          <section key={topic}>
            <h3 className="label">{t(`privacy.${topic}.title`)}</h3>
            <p>{t(`privacy.${topic}.text`)}</p>
          </section>
        ))}
        <section>
          <h3 className="label">{t('privacy.contact.title')}</h3>
          <p>
            {/* Some mail programs read + as a space. */}
            <Trans i18nKey="privacy.contact.mail" values={{ mail: MAIL }} components={{ a: <a href={`mailto:${MAIL.replaceAll('+', '%2B')}`} /> }} />
          </p>
          <p><Trans i18nKey="privacy.contact.github" components={{ a: <a href={SECURITY} /> }} /></p>
        </section>
      </main>
    </Frame>
  );
}
