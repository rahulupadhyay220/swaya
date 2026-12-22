import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

interface TextContentProps {
  username: string;
  caption: string;
}

export const TextContent: React.FC<TextContentProps> = React.memo(({ username, caption }) => {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);

  const shouldTruncate = caption.length > 110 && !expanded;
  const displayText = shouldTruncate ? `${caption.slice(0, 110)}...` : caption;

  const tokens = displayText.split(/(\s+)/);

  return (
    <div className="mt-1 px-3 text-sm leading-relaxed sm:px-0">
      <span className="font-semibold me-1.5">{username}</span>
      <span>
        {tokens.map((tok, i) => {
          if (tok.startsWith('#') || tok.startsWith('@')) {
            return (
              <span key={i} className="font-medium text-[var(--sw-accent)]">
                {tok}
              </span>
            );
          }
          return <React.Fragment key={i}>{tok}</React.Fragment>;
        })}
      </span>
      {shouldTruncate && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="ms-1 text-[var(--sw-text-secondary)] hover:text-[var(--sw-text)]"
        >
          {t('feed.more')}
        </button>
      )}
    </div>
  );
});
TextContent.displayName = 'TextContent';
