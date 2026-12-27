import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { computer } from "./bridge";
import {
  agentMode,
  dropAsks,
  pull,
  sendAsks,
  sendHere,
  useDownload,
  useKept,
  useStore,
  type Held,
} from "./store";
import { Sent } from "./Blocks";
import { Icon, Progress, Spinner, askCard, byPower, modelName } from "./ui";

// Answer is one of a question's answers: what it does, and a word on it.
type Answer = { label: string; note?: string; onPick(): void };

// Ask is a question Ollama asks in the chat: a card with what it's about,
// then numbered answers, the first the one to pick.
// The arrow keys move between them, Return or an answer's number picks
// one, and Escape closes the card when it can be closed. A card that asks
// as it arrives takes the keys at once.
export function Ask({
  icon,
  title,
  detail,
  badge,
  answers,
  waiting,
  focus,
  onClose,
  children,
}: {
  icon: string;
  title: string;
  detail?: string;
  // badge goes at the end of the title's line.
  badge?: ReactNode;
  answers: Answer[];
  // waiting says what the card waits on, such as signing in.
  waiting?: string;
  focus?: boolean;
  onClose?: () => void;
  // children go between what it's about and the answers.
  children?: ReactNode;
}) {
  const card = useRef<HTMLDivElement>(null);
  const [chosen, setAt] = useState(0);
  const at = Math.min(chosen, answers.length - 1);

  useEffect(() => {
    if (focus) card.current?.focus({ preventScroll: true });
  }, [focus]);

  const keys = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const n = Number(e.key);
    let pick = -1;
    if (n >= 1 && n <= answers.length) pick = n - 1;
    else if (e.key === "Enter") pick = at;
    else if (e.key === "ArrowDown") setAt((at + 1) % answers.length);
    else if (e.key === "ArrowUp")
      setAt((at + answers.length - 1) % answers.length);
    else if (e.key === "Escape" && onClose) onClose();
    else return;
    e.preventDefault();
    if (pick >= 0) answers[pick].onPick();
  };

  return (
    <div
      ref={card}
      tabIndex={-1}
      onKeyDown={keys}
      className={`${askCard} origin-bottom-left animate-arrive p-2.5 outline-none`}
    >
      <div className="flex items-start gap-3 px-2.5 pt-2">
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
          {detail && (
            <div className="mt-1.5 text-[14px] leading-[1.5] text-muted">
              {detail}
            </div>
          )}
        </div>
        {onClose && (
          <button
            type="button"
            title="Close"
            aria-label="Close"
            onClick={onClose}
            className="-mt-0.5 -mr-1 grid size-7 shrink-0 place-items-center rounded-lg text-subtle hover:bg-hover hover:text-ink"
          >
            <Icon name="xmark" size={10.5} weight="semibold" />
          </button>
        )}
      </div>
      {children && <div className="mt-4 px-2.5">{children}</div>}
      {answers.length > 0 && (
        <div className="mt-4 flex flex-col gap-1">
          {answers.map((a, i) => (
            <button
              key={a.label}
              type="button"
              onClick={a.onPick}
              onMouseEnter={() => setAt(i)}
              className={`flex w-full items-start gap-3.5 rounded-[12px] px-2.5 py-2.5 text-left transition-colors ${i === at ? "bg-active" : ""}`}
            >
              <span
                className={`grid size-6 shrink-0 place-items-center rounded-[7px] border text-[12.5px] font-medium ${i === at ? "border-transparent bg-ink text-page" : "border-line bg-page text-muted"}`}
              >
                {i + 1}
              </span>
              <span className="flex min-w-0 flex-col gap-0.5 pt-px">
                <span className="text-[14px] leading-[22px] font-medium">
                  {a.label}
                </span>
                {a.note && (
                  <span className="text-[13.5px] leading-[1.4] text-muted">
                    {a.note}
                  </span>
                )}
              </span>
            </button>
          ))}
        </div>
      )}
      {waiting && (
        <div className="flex items-center gap-2 px-2.5 pt-2 pb-1 text-[13.5px] text-muted">
          <Spinner small /> {waiting}
        </div>
      )}
      {answers.length === 0 && !waiting && <div className="h-1" />}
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
// sent messages go, while the person is signed out: it signs in and
// sends once they're back, or sends to a model here instead. Closing it
// puts them back in the box.
export function CloudAsk() {
  const asks = useHeld().filter((a) => !a.download);
  const works = useStore(agentMode);
  const [models] = useKept("models");
  const ask = asks.at(-1);
  if (!ask) return null;

  const name = modelName(ask.model);
  const here = byPower(models?.models ?? []).find(
    (m) => !m.cloud && m.installed,
  );
  const answers: Answer[] = [
    {
      label: "Sign in to send",
      note: "An account is free. Cloud models require a plan or usage credits.",
      onPick: () => sendAsks(asks),
    },
  ];
  if (here) {
    answers.push({
      label: `Send to ${modelName(here.name)} instead`,
      note: `Runs on your ${computer}`,
      onPick: () => sendHere(asks, here.name),
    });
  }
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
          focus
          icon="cloud"
          title="Send to Ollama Cloud?"
          badge={<Retention />}
          detail={`${name} runs in Ollama Cloud, not on your ${computer}. It sees your ${messages(asks)}${works ? ", and the files it reads to answer" : ""}.`}
          answers={answers}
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
// from here, or they go to a model that's here already. Closing it puts them
// back in the box, and leaves the download going.
function DownloadAsk({ model, asks }: { model: string; asks: Held[] }) {
  const pulls = useStore((s) => s.pulls);
  const [models] = useKept("models");
  const size = useDownload(models?.models.find((m) => m.name === model));

  const name = modelName(model);
  const now = pulls[model];
  const going = !!now && !now.done;
  const here = byPower(models?.models ?? []).find(
    (m) => !m.cloud && m.installed,
  );
  const answers: Answer[] = [];
  if (!going) {
    answers.push({
      label: now?.error ? "Try again" : "Download",
      note: size || undefined,
      onPick: () => pull(model),
    });
  }
  if (here) {
    answers.push({
      label: `Send to ${modelName(here.name)} instead`,
      note: "Already downloaded",
      onPick: () => sendHere(asks, here.name),
    });
  }
  return (
    <>
      {asks.map((a) => (
        <Sent key={a.key} text={a.text} files={a.files} />
      ))}
      {!asks.at(-1)!.sending && (
        <Ask
          key={asks[0].chat}
          focus
          icon="arrow.down.circle"
          title={going ? `Downloading ${name}` : `${name} isn't downloaded yet`}
          detail={
            now?.error
              ? `The download stopped: ${now.error}`
              : `Your ${messages(asks)} will be sent once the model is downloaded.`
          }
          answers={answers}
          onClose={() => dropAsks(asks)}
        >
          {going && <Progress pull={now} />}
        </Ask>
      )}
    </>
  );
}
