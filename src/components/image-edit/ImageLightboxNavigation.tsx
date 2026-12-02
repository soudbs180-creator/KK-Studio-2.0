export default function ImageLightboxNavigation({
  index,
  count,
  onSwitch,
}: {
  index: number;
  count: number;
  onSwitch: (delta: number) => void;
}) {
  return (
    <nav
      className="image-lightbox-navigation"
      aria-label="图片浏览"
      data-pencil-node="rEetx"
    >
      <button
        type="button"
        className="ui-button"
        aria-label="上一张图片"
        aria-disabled={index === 0}
        data-pencil-node="oMscA"
        onClick={() => onSwitch(-1)}
      >
        上一张
      </button>
      <span aria-live="polite" data-pencil-node="a3xRS">
        {index + 1} / {count}
      </span>
      <button
        type="button"
        className="ui-button"
        aria-label="下一张图片"
        aria-disabled={index === count - 1}
        data-pencil-node="mjYnh"
        onClick={() => onSwitch(1)}
      >
        下一张
      </button>
    </nav>
  );
}
