import { forwardRef, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-ghost' | 'white';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface SharedProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  loading?: boolean;
  arrow?: boolean;
  className?: string;
  children: ReactNode;
}

type NativeButtonProps = SharedProps &
  ButtonHTMLAttributes<HTMLButtonElement> & {
    to?: undefined;
    href?: undefined;
  };

type RouterLinkProps = SharedProps &
  Omit<LinkProps, 'className' | 'children'> & {
    to: string;
    href?: undefined;
    disabled?: boolean;
  };

type AnchorButtonProps = SharedProps &
  AnchorHTMLAttributes<HTMLAnchorElement> & {
    href: string;
    to?: undefined;
    disabled?: boolean;
  };

export type ButtonProps = NativeButtonProps | RouterLinkProps | AnchorButtonProps;

function buildClasses({
  variant = 'secondary',
  size = 'md',
  block,
  loading,
  arrow,
  className,
}: Pick<SharedProps, 'variant' | 'size' | 'block' | 'loading' | 'arrow' | 'className'>): string {
  return [
    'elb-btn',
    `elb-btn-${variant}`,
    `elb-btn-${size}`,
    block && 'elb-btn-block',
    loading && 'is-loading',
    arrow && 'elb-btn-arrow',
    className,
  ]
    .filter(Boolean)
    .join(' ');
}

function renderBody(children: ReactNode, loading?: boolean) {
  if (!loading) return children;
  return (
    <>
      <span className="elb-btn-content" aria-hidden="true">{children}</span>
      <span className="elb-btn-spinner-wrap" role="status" aria-label="Loading">
        <span className="elb-btn-spinner" aria-hidden="true" />
      </span>
    </>
  );
}

/**
 * Shared Button matching the public landing page buttons (Register, Client login, Start advertising, How it works).
 * Supports native <button>, React Router <Link> (`to`), and <a> (`href`), with non-jumping loading spinner.
 */
export const Button = forwardRef<HTMLElement, ButtonProps>(function Button(props, ref) {
  const {
    variant = 'secondary',
    size = 'md',
    block,
    loading,
    arrow,
    className,
    children,
    ...rest
  } = props;

  const classes = buildClasses({ variant, size, block, loading, arrow, className });

  if ('to' in props && props.to !== undefined) {
    const { to, disabled, ...linkRest } = rest as Omit<RouterLinkProps, keyof SharedProps>;
    return (
      <Link
        ref={ref as React.Ref<HTMLAnchorElement>}
        to={to}
        className={classes}
        aria-disabled={disabled || loading || undefined}
        {...linkRest}
      >
        {renderBody(children, loading)}
      </Link>
    );
  }

  if ('href' in props && props.href !== undefined) {
    const { href, disabled, ...anchorRest } = rest as Omit<AnchorButtonProps, keyof SharedProps>;
    return (
      <a
        ref={ref as React.Ref<HTMLAnchorElement>}
        href={href}
        className={classes}
        aria-disabled={disabled || loading || undefined}
        {...anchorRest}
      >
        {renderBody(children, loading)}
      </a>
    );
  }

  const { type = 'button', disabled, ...btnRest } = rest as Omit<NativeButtonProps, keyof SharedProps>;
  return (
    <button
      ref={ref as React.Ref<HTMLButtonElement>}
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...btnRest}
    >
      {renderBody(children, loading)}
    </button>
  );
});
