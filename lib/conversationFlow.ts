type Message = {role: string; content: string};

/** Acknowledgment prefixes are common: "알겠어요. 잘자요", "네 내일봐요". */
export function isFarewell(text: string) {
  const compact = text.trim().replace(/\s+/g, "");
  const farewell = compact.replace(/^(?:(?:네|넵|응|알겠어요|알겠습니다|좋아요|고마워요|그럼)[,.!~…]*)+/, "");
  return /^(?:잘가(?:요)?|안녕히(?:가세요|계세요)|바이|잘자(?:요)?|내일(?:봐요|뵈어요|뵙겠습니다)|다음에(?:봐요|뵈어요)|오늘은여기까지(?:할게요|해요)?|그만(?:할게요|할래요|하자|해요)|이만(?:갈게요|가볼게요|잘게요))[.!~…]*$/.test(farewell);
}

export function isClosingTurn(messages: Message[]) {
  const users = messages.filter(m => m.role === "user");
  for (let i = users.length - 1; i >= 0; i--) {
    if (isFarewell(users[i].content)) return true;
    if (!/^(네|넵|응|알겠어요|고마워요)[.!~\s]*$/.test(users[i].content.trim())) return false;
  }
  return false;
}
