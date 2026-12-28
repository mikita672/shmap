import { useState } from "react";
import { TextInput, View } from "react-native";
import { AttachMenu } from "@/components/chats/attach-menu";
import { RoundButton } from "@/components/ui/round-button";
import { cleanText } from "@/lib/clean-text";

const MAX_LENGTH = 2000;

export interface ComposerProps {
  onSend?: (text: string) => void;
  onSendPlace?: () => void;
  onStartRoute?: () => void;
}

export function Composer({ onSend, onSendPlace, onStartRoute }: ComposerProps) {
  const [text, setText] = useState("");
  const cleaned = cleanText(text);

  const handleSend = () => {
    if (!onSend || !cleaned) return;
    onSend(cleaned);
    setText("");
  };

  return (
    <View className="flex-row items-end gap-2 bg-background px-3 py-2">
      <AttachMenu onSendPlace={onSendPlace} onStartRoute={onStartRoute} />
      <View className="min-h-12 flex-1 justify-center rounded-3xl bg-surface px-5">
        <TextInput
          value={text}
          onChangeText={setText}
          multiline
          maxLength={MAX_LENGTH}
          placeholder="Message"
          accessibilityLabel="Message"
          testID="composer-input"
          className="max-h-[134px] py-3 text-base text-on-surface placeholder:text-on-surface-muted"
        />
      </View>
      <RoundButton
        icon="send"
        variant="filled"
        size="md"
        accessibilityLabel="Send"
        testID="composer-send"
        disabled={!onSend || !cleaned}
        onPress={handleSend}
      />
    </View>
  );
}
