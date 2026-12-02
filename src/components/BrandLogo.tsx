const PEN_MARKS = {
  app: {
    node: "JZ44z",
    size: 24,
    path: "M13.77534 0.00687c1.51028 0.21234 2.04614 5.28379 1.19685 11.32729-0.02583 0.18378-0.05319 0.3663-0.08095 0.54755 2.64498 1.69932 4.40636 4.65218 4.44858 8.01947-1.31568 1.29732-3.12155 2.09881-5.11523 2.09882l-9.10878 0c-1.99384-0.00001-3.80011-0.80133-5.11581-2.09882 0.04221-3.36707 1.80392-6.32009 4.44858-8.01947-0.02775-0.18122-0.05454-0.36379-0.08037-0.54755-0.84933-6.04326-0.31327-11.11466 1.19685-11.32729 1.41801-0.19924 3.19079 3.95601 4.10514 9.46668 0.9143-5.51053 2.68718-9.66559 4.10514-9.46668z",
    transform: "translate(3.56 2.4) scale(0.872727)",
  },
  hero: {
    node: "X3hx5D",
    size: 40,
    path: "M23.2666 0.01161c2.55087 0.35865 3.45593 8.92434 2.02149 19.13184-0.04363 0.31041-0.08984 0.61868-0.13672 0.9248 4.46738 2.87016 7.44236 7.85755 7.51367 13.54492-2.22219 2.19118-5.2723 3.5449-8.63965 3.54492l-15.38477 0c-3.3676-0.00002-6.4184-1.35346-8.64062-3.54492 0.07129-5.68699 3.04683-10.67466 7.51367-13.54492-0.04687-0.30608-0.09212-0.61444-0.13574-0.9248-1.43452-10.20709-0.52911-18.77271 2.02148-19.13184 2.39502-0.33651 5.38926 6.68171 6.9336 15.98926 1.54426-9.30731 4.53866-16.32523 6.93359-15.98926z",
    transform: "translate(5.93 4) scale(0.8612)",
  },
} as const;

const LOGOS = {
  sidebarAccount: { file: "logo-sidebar-account", size: 16 },
  model: { file: "logo-model", size: 20 },
  credit: { file: "logo-credit", size: 11 },
} as const;

export default function BrandLogo({
  variant = "app",
  className,
}: {
  variant?: keyof typeof PEN_MARKS | keyof typeof LOGOS;
  className?: string;
}) {
  if (variant === "app" || variant === "hero") {
    const mark = PEN_MARKS[variant];
    return (
      <svg
        className={className}
        width={mark.size}
        height={mark.size}
        viewBox={`0 0 ${mark.size} ${mark.size}`}
        aria-hidden="true"
        data-brand-logo={variant}
        data-pencil-node={mark.node}
      >
        <path fill="currentColor" d={mark.path} transform={mark.transform} />
      </svg>
    );
  }
  const logo = LOGOS[variant];
  return (
    <img
      className={className}
      src={`/design/figma/${logo.file}.svg`}
      width={logo.size}
      height={logo.size}
      alt=""
      draggable={false}
      data-brand-logo={variant}
    />
  );
}
