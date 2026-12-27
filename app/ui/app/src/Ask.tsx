import { useEffect, useRef, type KeyboardEvent } from "react";
import { computer } from "./bridge";
import { agentMode, dropAsks, sendAsks, useStore } from "./store";
import { Sent } from "./Blocks";
import { Icon, Pill, Spinner, askCard, modelName } from "./ui";

// Retention says Ollama Cloud keeps none of what it's sent, which Ollama
// calls zero data retention. The pointer on it says more at once.
export function Retention() {
  return (
    <span className="group relative inline-flex shrink-0 items-center gap-1.5 rounded-full bg-green-bg px-2.5 py-[3px] text-[12.5px] font-medium text-green">
      <Icon name="lock.shield.fill" size={11.5} weight="semibold" />
      Zero data retention
      <span
        role="tooltip"
        className="float pointer-events-none absolute top-[calc(100%+8px)] left-0 z-10 w-[260px] rounded-[12px] p-3 text-[13px] leading-[1.45] font-normal text-ink opacity-0 transition-opacity group-hover:opacity-100"
      >
        Ollama never keeps or trains on your messages or the files sent with
        them.
      </span>
    </span>
  );
}

// CloudAsk holds messages for a model in Ollama Cloud in their chat, where
// sent messages go, while the person is signed out: it signs in, and sends
// once they're back. It takes the keys as it arrives: Return signs in, and
// Escape closes it, which puts the messages back in the box.
export function CloudAsk() {
  const all = useStore((s) => s.asks);
  const chat = useStore((s) => s.open?.chat.id);
  const works = useStore(agentMode);
  const asks = all.filter((a) => a.chat === chat);
  const ask = asks.at(-1);
  const shows = !!ask && !ask.sending;
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    card.current?.focus({ preventScroll: true });
  }, [chat, shows]);
  if (!ask) return null;

  const keys = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Escape") dropAsks(asks);
    else if (e.key === "Enter" && e.target === card.current) sendAsks(asks);
    else return;
    e.preventDefault();
  };
  return (
    <>
      {asks.map((a) => (
        <div
          key={a.key}
          className="contents [&>*]:origin-bottom-right [&>*]:animate-arrive"
        >
          <Sent text={a.text} files={a.files} />
        </div>
      ))}
      {shows && (
        <div
          key={"ask:" + chat}
          ref={card}
          tabIndex={-1}
          onKeyDown={keys}
          className={`${askCard} flex origin-bottom-left animate-arrive items-start gap-3 p-5 outline-none`}
        >
          <span className="mt-[3px] text-text2">
            <Icon name="cloud" size={16} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <div className="text-[15px] leading-[22px] font-semibold">
                Send to Ollama Cloud?
              </div>
              <Retention />
            </div>
            <div className="mt-1.5 text-[14px] leading-[1.5] text-muted">
              {`${modelName(ask.model)} runs in Ollama Cloud, not on your ${computer}. It sees your ${asks.length > 1 ? "messages" : "message"}${works ? ", and the files it reads to answer" : ""}.`}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-muted">
              <Pill primary onClick={() => sendAsks(asks)}>
                Sign in to send
              </Pill>
              {ask.waiting ? (
                <span className="flex items-center gap-2">
                  <Spinner small /> Finish signing in in your browser
                </span>
              ) : (
                "An account is free. Cloud models require a plan or usage credits."
              )}
            </div>
          </div>
          <button
            type="button"
            title="Close"
            aria-label="Close"
            onClick={() => dropAsks(asks)}
            className="-mt-0.5 -mr-1 grid size-7 shrink-0 place-items-center rounded-lg text-subtle hover:bg-hover hover:text-ink"
          >
            <Icon name="xmark" size={10.5} weight="semibold" />
          </button>
        </div>
      )}
    </>
  );
}
