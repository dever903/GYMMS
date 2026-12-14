import React from 'react';

/** Centered fluid-width wrapper scaling smoothly from 320px phones to 4K TVs. */
export function Container({
  children,
  className = '',
  style,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div className={`container r-container ${className}`} style={style}>
      {children}
    </div>
  );
}

/** Vertical section rhythm driven by --space-2xl clamp spacing. */
export function Section({
  children,
  id,
  className = '',
  containerClassName = '',
  contained = true,
  style,
}: {
  children: React.ReactNode;
  id?: string;
  className?: string;
  containerClassName?: string;
  contained?: boolean;
  style?: React.CSSProperties;
}) {
  return (
    <section id={id} className={`r-section ${className}`} style={style}>
      {contained ? <Container className={containerClassName}>{children}</Container> : children}
    </section>
  );
}

/** Auto-fitting responsive grid adapting columns based on available container space. */
export function Grid({
  children,
  minItemWidth = '260px',
  gap = 'var(--space-md)',
  className = '',
  style,
}: {
  children: React.ReactNode;
  minItemWidth?: string;
  gap?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      className={`r-grid-auto ${className}`}
      style={
        {
          '--grid-min': minItemWidth,
          '--grid-gap': gap,
          ...style,
        } as React.CSSProperties
      }
    >
      {children}
    </div>
  );
}

/** Vertical stack primitive using fluid CSS gap. */
export function Stack({
  children,
  gap = 'var(--space-md)',
  className = '',
  style,
}: {
  children: React.ReactNode;
  gap?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      className={`r-stack ${className}`}
      style={{ '--stack-gap': gap, ...style } as React.CSSProperties}
    >
      {children}
    </div>
  );
}

/** Wrapping flex cluster row with gap. */
export function Cluster({
  children,
  gap = 'var(--space-sm)',
  className = '',
  style,
}: {
  children: React.ReactNode;
  gap?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      className={`r-cluster ${className}`}
      style={{ '--cluster-gap': gap, ...style } as React.CSSProperties}
    >
      {children}
    </div>
  );
}

/** Two-column split that automatically stacks vertically below 800px. */
export function Split({
  children,
  gap = 'var(--space-xl)',
  className = '',
  style,
}: {
  children: React.ReactNode;
  gap?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      className={`r-split ${className}`}
      style={{ '--split-gap': gap, ...style } as React.CSSProperties}
    >
      {children}
    </div>
  );
}

/** Container-query card shell that adapts spacing to its own column width. */
export function Card({
  children,
  className = '',
  style,
  onMouseMove,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  onMouseMove?: React.MouseEventHandler<HTMLElement>;
}) {
  return (
    <article
      onMouseMove={onMouseMove}
      className={`r-cq-card ${className}`}
      style={style}
    >
      {children}
    </article>
  );
}

/** Fluid typography heading bound to --step-1 .. --step-4 CSS tokens. */
export function Heading({
  level = 2,
  step,
  children,
  className = '',
  style,
}: {
  level?: 1 | 2 | 3 | 4;
  step?: 1 | 2 | 3 | 4;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  const Tag = `h${level}` as const;
  const resolvedStep = step ?? (level === 1 ? 4 : level === 2 ? 3 : level === 3 ? 2 : 1);
  return (
    <Tag className={`r-step-${resolvedStep} ${className}`} style={style}>
      {children}
    </Tag>
  );
}

/**
 * CLS-free responsive image helper enforcing explicit aspect/dimensions,
 * lazy loading (or eager high-priority for heroes), and intentional object-fit.
 */
export function ResponsiveImage({
  src,
  alt,
  width,
  height,
  sizes = '(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 33vw',
  srcSet,
  priority = false,
  fit = 'cover',
  objectPosition = 'center center',
  className = '',
  style,
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
  sizes?: string;
  srcSet?: string;
  priority?: boolean;
  fit?: 'cover' | 'contain';
  objectPosition?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <img
      src={src}
      srcSet={srcSet}
      sizes={srcSet ? sizes : undefined}
      alt={alt}
      width={width}
      height={height}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      decoding="async"
      className={`${fit === 'contain' ? 'object-contain' : 'object-cover'} ${className}`}
      style={{ objectPosition, ...style }}
    />
  );
}

/** Horizontal scroll container preventing wide tables from breaking viewport width. */
export function TableWrap({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`r-table-wrap ${className}`}>{children}</div>;
}

/** Aspect-ratio 16/9 container for videos and embedded maps. */
export function EmbedFrame({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`r-embed-16-9 ${className}`}>{children}</div>;
}
