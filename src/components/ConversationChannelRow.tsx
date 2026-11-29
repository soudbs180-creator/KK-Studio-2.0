import ConversationChannelSelector from "./ConversationChannelSelector";

/** 4.0.16: one compact persistent row, not a large top-of-panel form. */
export default function ConversationChannelRow({
  value,
  disabled,
  onChange,
}: {
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="conversation-channel-row">
      <ConversationChannelSelector
        value={value}
        disabled={disabled}
        onChange={onChange}
      />
    </div>
  );
}
