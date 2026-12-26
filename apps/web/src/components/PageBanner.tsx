import type { CSSProperties, ReactNode } from 'react';

interface PageBannerProps {
  title: string;
  description?: string;
  variant?: 'hero' | 'section' | 'compact';
  image?: { src: string; alt: string; focalPoint?: string };
  actions?: ReactNode;
}
export function PageBanner({
  title,
  description,
  variant = 'section',
  image,
  actions,
}: PageBannerProps) {
  return (
    <section className={`page-banner page-banner--${variant} ${image ? 'page-banner--photo' : ''}`}>
      {image ? (
        <img
          className="page-banner__image"
          src={image.src}
          alt={image.alt}
          style={{ objectPosition: image.focalPoint ?? 'center' } as CSSProperties}
          fetchPriority={variant === 'hero' ? 'high' : 'auto'}
          width={1536}
          height={1024}
        />
      ) : null}
      <div className="container page-banner__content">
        <h1 tabIndex={-1}>{title}</h1>
        {description ? <p>{description}</p> : null}
        {actions ? <div className="button-group">{actions}</div> : null}
      </div>
      {image ? <span className="page-banner__caption">Imagen ilustrativa</span> : null}
    </section>
  );
}
