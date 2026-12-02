import React, {
  forwardRef,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import UiIcon, { type UiIconName } from "../UiIcon";

export type ButtonHeightTier = "44px" | "40px" | "32px" | "24px" | "16px";
export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  heightTier?: ButtonHeightTier;
  variant?: ButtonVariant;
  isLoading?: boolean;
  isPill?: boolean;
  prefixIcon?: UiIconName | ReactNode;
  suffixIcon?: UiIconName | ReactNode;
  decoupleTouchHit?: boolean;
}

const BUTTON_PENCIL_NODES: Record<string, string> = {
  "icon:44:primary": "yywSl",
  "icon:44:default": "USzeg",
  "icon:sm:ghost": "UZL07",
  "icon:sm:default": "HQvfy",
  danger: "F5l9fb",
  "ghost:lg": "PV2TB",
  "ghost:sm": "hUW4H",
  "primary:lg:pill": "Q5NpE",
  "primary:lg:rect": "quL5R",
  "primary:sm:pill": "arLXx",
  "primary:sm:rect": "R9Jozl",
  "secondary:lg:pill": "wJe4s",
  "secondary:lg:rect": "IQ2sd",
  "secondary:sm:pill": "o0TCkt",
  "secondary:sm:rect": "Y9tqW",
};

function resolveButtonPencilNode(
  heightTier: ButtonHeightTier,
  variant: ButtonVariant,
  isPill: boolean,
  isIconOnly: boolean,
): string {
  if (isIconOnly) {
    if (heightTier === "44px") {
      return BUTTON_PENCIL_NODES[
        variant === "primary" ? "icon:44:primary" : "icon:44:default"
      ];
    }
    return BUTTON_PENCIL_NODES[
      variant === "ghost" ? "icon:sm:ghost" : "icon:sm:default"
    ];
  }
  if (variant === "danger") return BUTTON_PENCIL_NODES.danger;
  const sizeKey = heightTier === "44px" || heightTier === "40px" ? "lg" : "sm";
  if (variant === "ghost") return BUTTON_PENCIL_NODES[`ghost:${sizeKey}`];
  const shapeKey = isPill ? "pill" : "rect";
  return BUTTON_PENCIL_NODES[`${variant}:${sizeKey}:${shapeKey}`] ?? "Y9tqW";
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      children,
      heightTier = "32px",
      variant = "secondary",
      isLoading = false,
      isPill = false,
      prefixIcon,
      suffixIcon,
      decoupleTouchHit = true,
      disabled = false,
      className = "",
      type = "button",
      ...rest
    },
    ref,
  ) {
    const isCompactTier = heightTier !== "44px";
    const shouldDecouple = decoupleTouchHit && isCompactTier;

    const tierClassMap: Record<ButtonHeightTier, string> = {
      "44px": "kk-button--44",
      "40px": "kk-button--40",
      "32px": "kk-button--32",
      "24px": "kk-button--24",
      "16px": "kk-button--16",
    };

    const isIconOnly = children === undefined || children === null;
    const iconSizeMap: Record<ButtonHeightTier, number> = isIconOnly
      ? {
          "44px": 20,
          "40px": 20,
          "32px": 16,
          "24px": 16,
          "16px": 12,
        }
      : {
          "44px": 20,
          "40px": 16,
          "32px": 12,
          "24px": 16,
          "16px": 12,
        };

    const iconSize = iconSizeMap[heightTier];

    const classNames = [
      "kk-button",
      tierClassMap[heightTier],
      isIconOnly ? "kk-button--icon" : "",
      `kk-button--${variant}`,
      isPill ? "kk-button--pill" : "",
      shouldDecouple ? "kk-button--decoupled-hit" : "",
      isLoading ? "is-loading" : "",
      className,
    ]
      .filter(Boolean)
      .join(" ");

    const renderIcon = (icon: UiIconName | ReactNode) => {
      if (!icon) return null;
      if (typeof icon === "string") {
        return <UiIcon name={icon as UiIconName} size={iconSize} />;
      }
      return icon;
    };

    return (
      <button
        ref={ref}
        type={type}
        className={classNames}
        disabled={disabled || isLoading}
        aria-busy={isLoading}
        aria-disabled={disabled || isLoading}
        data-height-tier={heightTier}
        data-pencil-group="SuCR1"
        data-pencil-node={resolveButtonPencilNode(
          heightTier,
          variant,
          isPill,
          isIconOnly,
        )}
        {...rest}
      >
        {isLoading ? (
          <span className="kk-button__spinner" aria-hidden="true">
            <UiIcon name="loading" size={iconSize} />
          </span>
        ) : (
          renderIcon(prefixIcon)
        )}
        {children !== undefined && children !== null && (
          <span className="kk-button__label">{children}</span>
        )}
        {!isLoading && renderIcon(suffixIcon)}
      </button>
    );
  },
);

export default Button;
