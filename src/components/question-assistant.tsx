import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import "katex/dist/katex.min.css";
import { supabase } from "@/integrations/supabase/client";
import { fetchAssistantChat } from "@/lib/data";
import { MAX_ASSISTANT_MESSAGE, parseStreamLine, STARTER_MESSAGE, type AssistantRole } from "@/lib/assistant";
import { Conversation, ConversationContent, ConversationEmptyState, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { PromptInput, PromptInputFooter, PromptInputSubmit, PromptInputTextarea } from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Button } from "@/components/ui/button";
import { ErrorState, LoadingState, Logo } from "@/components/common";
import { useConfirmation } from "@/components/confirmation";

type Status = "ready" | "submitted" | "streaming" | "error";
type Bubble = { key: string; role: AssistantRole; content: string };

const USER_BUBBLE = "group-[.is-user]:bg-primary group-[.is-user]:text-primary-foreground";

/** One private chat per student and question: explains the question step by step and answers follow-ups. */
export default function QuestionAssistant({ questionId, userId }: { questionId: string; userId: string }) {
  const qc = useQueryClient();
  const confirmation = useConfirmation();
  const key = ["question", questionId, "assistant", userId];
  const history = useQuery({ queryKey: key, queryFn: () => fetchAssistantChat(questionId, userId) });
  const [status, setStatus] = useState<Status>("ready");
  // The exchange in progress, shown until the saved copy arrives from the database.
  const [live, setLive] = useState<Bubble[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const busy = status === "submitted" || status === "streaming";

  const focusInput = () => boxRef.current?.querySelector("textarea")?.focus({ preventScroll: true });
  useEffect(() => {
    if (!history.isPending) focusInput();
  }, [history.isPending]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const send = async (raw: string) => {
    const text = raw.trim();
    if (!text || busy) return;
    const stamp = Date.now();
    const before = history.data?.length ?? 0;
    setFailure(null);
    setLive([{ key: `u${stamp}`, role: "user", content: text }]);
    setStatus("submitted");
    const abort = new AbortController();
    abortRef.current = abort;
    let answer = "";
    let problem: string | null = null;
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Asistanı kullanmak için giriş yapmalısın.");
      const res = await fetch("/api/soru-asistani", {
        method: "POST",
        headers: { "content-type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ questionId, message: text }),
        signal: abort.signal,
      });
      if (!res.ok || !res.body) {
        const body: unknown = await res.json().catch(() => null);
        const message = body && typeof body === "object" && "error" in body && typeof body.error === "string" ? body.error : "Asistan şu an yanıt veremedi. Lütfen tekrar dene.";
        throw new Error(message);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          const item = parseStreamLine(line);
          if (!item) continue;
          if (item.t === "e") problem = item.m;
          if (item.t !== "d") continue;
          answer += item.v;
          setStatus("streaming");
          setLive([
            { key: `u${stamp}`, role: "user", content: text },
            { key: `a${stamp}`, role: "assistant", content: answer },
          ]);
        }
      }
    } catch (error) {
      if (!abort.signal.aborted) problem = error instanceof Error ? error.message : "Asistan şu an yanıt veremedi. Lütfen tekrar dene.";
    }
    abortRef.current = null;
    // Swap the in-progress exchange for the saved one once it is there; otherwise keep showing it.
    const fresh = await history.refetch();
    if ((fresh.data?.length ?? 0) > before) setLive([]);
    setFailure(problem);
    setStatus(problem ? "error" : "ready");
    focusInput();
  };

  const clear = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("ai_chat_messages").delete().eq("question_id", questionId).eq("user_id", userId);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      setLive([]);
      setFailure(null);
      setStatus("ready");
      await qc.invalidateQueries({ queryKey: key });
      toast.success("Sohbet temizlendi.");
    },
    onError: (e) => toast.error(e.message),
  });

  if (history.isPending) return <LoadingState />;
  if (history.isError) return <ErrorState message={history.error.message} onRetry={() => void history.refetch()} />;

  const bubbles: Bubble[] = [...history.data.map((m) => ({ key: m.id, role: m.role, content: m.content })), ...live];

  return (
    <div ref={boxRef}>
      {confirmation.dialog}
      <div className="flex h-[30rem] max-h-[70vh] flex-col overflow-hidden rounded-xl border border-border bg-background">
        <Conversation>
          <ConversationContent className="gap-5">
            {bubbles.length === 0 ? (
              <ConversationEmptyState>
                <Logo className="size-12" />
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold">Kampüs Asistanı</h3>
                  <p className="text-sm text-muted-foreground">Bu soruyu adım adım anlatabilirim; takıldığın yeri de sorabilirsin.</p>
                </div>
                <Button size="sm" disabled={busy} onClick={() => void send(STARTER_MESSAGE)}>
                  Adım adım çöz
                </Button>
              </ConversationEmptyState>
            ) : (
              bubbles.map((b, i) => (
                <Message key={b.key} from={b.role}>
                  <MessageContent className={USER_BUBBLE}>
                    {b.role === "assistant" ? <MessageResponse isAnimating={status === "streaming" && i === bubbles.length - 1}>{b.content}</MessageResponse> : <p className="whitespace-pre-wrap break-words">{b.content}</p>}
                  </MessageContent>
                </Message>
              ))
            )}
            {status === "submitted" ? (
              <Message from="assistant">
                <MessageContent>
                  <Shimmer>Soruyu inceliyorum…</Shimmer>
                </MessageContent>
              </Message>
            ) : null}
            {failure ? (
              <p role="alert" className="text-sm text-destructive">
                {failure}
              </p>
            ) : null}
          </ConversationContent>
          <ConversationScrollButton />
        </Conversation>
        <div className="border-t border-border p-3">
          <PromptInput onSubmit={(message) => void send(message.text ?? "")}>
            <PromptInputTextarea placeholder="Takıldığın yeri sor…" aria-label="Asistana mesaj yaz" maxLength={MAX_ASSISTANT_MESSAGE} />
            <PromptInputFooter className="justify-end">
              <PromptInputSubmit status={status} onStop={() => abortRef.current?.abort()} aria-label={busy ? "Yanıtı durdur" : "Gönder"} />
            </PromptInputFooter>
          </PromptInput>
        </div>
      </div>
      <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <p className="min-w-0 text-xs text-muted-foreground">Sohbeti yalnızca sen görürsün. Yapay zeka hata yapabilir; sonucu kontrol et.</p>
        {history.data.length > 0 ? (
          <Button
            variant="ghost"
            size="sm"
            disabled={busy || clear.isPending}
            onClick={() => confirmation.ask({ title: "Sohbet temizlensin mi?", description: "Bu soruya ait asistan sohbetin kalıcı olarak silinecek.", confirmLabel: "Evet, temizle", danger: true, onConfirm: () => clear.mutateAsync() })}
          >
            <Trash2 className="size-4" /> Sohbeti temizle
          </Button>
        ) : null}
      </div>
    </div>
  );
}
