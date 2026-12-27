import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { computer } from "./bridge";
import {
  agentMode,
  dropAsks,
  pull,
  sendAsks,
  useDownload,
  useKept,
  useStore,
  type Held,
} from "./store";
import { Sent } from "./Blocks";
import { Icon, Pill, Progress, Spinner, askCard, modelName } from "./ui";

// Ask is a card about messages held back in the chat: what it's about, and if
// there's something to do, a button for it, with a word on it. With a button it
// takes the keys as it arrives: Return presses it, and Escape closes the card.
function Ask({
  icon,
  title,
  detail,
  badge,
  action,
  waiting,
  onClose,
  children,
}: {
  icon: string;
  title: string;
  detail: string;
  // badge goes at the end of the title's line.
  badge?: ReactNode;
  action?: { label: string; note?: string; onClick(): void };
  // waiting says what the card waits on, such as signing in.
  waiting?: string;
  onClose: () => void;
  // children go under what it's about.
  children?: ReactNode;
}) {
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (action) card.current?.focus({ preventScroll: true });
  }, []);

  const keys = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Escape") onClose();
    else if (e.key === "Enter" && e.target === card.current && action)
      action.onClick();
    else return;
    e.preventDefault();
  };

  return (
    <div
      ref={card}
      tabIndex={-1}
      onKeyDown={keys}
      className={`${askCard} flex origin-bottom-left animate-arrive items-start gap-3 p-5 outline-none`}
    >
      <span className="mt-[3px] text-text2">
        <Icon name={icon} size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <div className="text-[15px] leading-[22px] font-semibold">
            {title}
          </div>
          {badge}
        </div>
        <div className="mt-1.5 text-[14px] leading-[1.5] text-muted">
          {detail}
        </div>
        {children && <div className="mt-4">{children}</div>}
        {(action || waiting) && (
          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-muted">
            {action && (
              <Pill primary onClick={action.onClick}>
                {action.label}
              </Pill>
            )}
            {waiting ? (
              <span className="flex items-center gap-2">
                <Spinner small /> {waiting}
              </span>
            ) : (
              action?.note
            )}
          </div>
        )}
      </div>
      <button
        type="button"
        title="Close"
        aria-label="Close"
        onClick={onClose}
        className="-mt-0.5 -mr-1 grid size-7 shrink-0 place-items-center rounded-lg text-subtle hover:bg-hover hover:text-ink"
      >
        <Icon name="xmark" size={10.5} weight="semibold" />
      </button>
    </div>
  );
}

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

const messages = (asks: Held[]) => (asks.length > 1 ? "messages" : "message");

// useHeld are the messages held back in the chat that's open.
function useHeld(): Held[] {
  const asks = useStore((s) => s.asks);
  const chat = useStore((s) => s.open?.chat.id);
  return asks.filter((a) => a.chat === chat);
}

// CloudAsk holds messages for a model in Ollama Cloud in their chat, where
// sent messages go, while the person is signed out: it signs in, and sends
// once they're back. Closing it puts them back in the box.
export function CloudAsk() {
  const asks = useHeld().filter((a) => !a.download);
  const works = useStore(agentMode);
  const ask = asks.at(-1);
  if (!ask) return null;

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
      {!ask.sending && (
        <Ask
          key={"ask:" + ask.chat}
          icon="cloud"
          title="Send to Ollama Cloud?"
          badge={<Retention />}
          detail={`${modelName(ask.model)} runs in Ollama Cloud, not on your ${computer}. It sees your ${messages(asks)}${works ? ", and the files it reads to answer" : ""}.`}
          action={{
            label: "Sign in to send",
            note: "An account is free. Cloud models require a plan or usage credits.",
            onClick: () => sendAsks(asks),
          }}
          waiting={
            ask.waiting ? "Finish signing in in your browser" : undefined
          }
          onClose={() => dropAsks(asks)}
        />
      )}
    </>
  );
}

// DownloadAsks hold messages in their chat while their models download.
export function DownloadAsks() {
  const asks = useHeld().filter((a) => a.download);
  return [...new Set(asks.map((a) => a.model))].map((model) => (
    <DownloadAsk
      key={model}
      model={model}
      asks={asks.filter((a) => a.model === model)}
    />
  ));
}

// DownloadAsk holds the messages for one model, which go by themselves once it
// has downloaded. A download that isn't going, such as one that failed, starts
// from here. Closing it puts them back in the box, and leaves the download
// going.
function DownloadAsk({ model, asks }: { model: string; asks: Held[] }) {
  const now = useStore((s) => s.pulls[model]);
  const [models] = useKept("models");
  const size = useDownload(models?.models.find((m) => m.name === model));
  const name = modelName(model);
  const going = !!now && !now.done;
  return (
    <>
      {asks.map((a) => (
        <Sent key={a.key} text={a.text} files={a.files} />
      ))}
      {!asks.at(-1)!.sending && (
        <Ask
          key={asks[0].chat}
          icon="arrow.down.circle"
          title={going ? `Downloading ${name}` : `${name} isn't downloaded yet`}
          detail={
            now?.error
              ? `The download stopped: ${now.error}`
              : `Your ${messages(asks)} will be sent once the model is downloaded.`
          }
          action={
            going
              ? undefined
              : {
                  label: now?.error ? "Try again" : "Download",
                  note: size || undefined,
                  onClick: () => pull(model),
                }
          }
          onClose={() => dropAsks(asks)}
        >
          {going && <Progress pull={now} />}
        </Ask>
      )}
    </>
  );
}
