import { notFound } from "next/navigation";
import { Card, H, More, PageTitle, when } from "@/app/app/_components/ui";
import { RULES, planOf, priceDp, type State } from "@/lib/evals/engine";
import { getAccount, getEvalAccess, getOffers, getWatch, loadBook, type AccountRow, type CardDb, type Offer, type Payout, type Watch } from "@/lib/evals/server";
import {
  acceptIntro, bracketDone, cancelledCard, closeAccount, closedCard, filledCard, markPassed, payoutReceived, placeCard, requestPayout,
  sendBalance, sizeFixed, skipCard, startAccount, startFunded,
} from "@/lib/evals/actions";
import { BalanceFields, Go, PlanPicker, Shot } from "./_components/client";

export const dynamic = "force-dynamic";

const usd = (v: number | null | undefined, dp = 2) => (v == null ? "—" : `${v < 0 ? "−" : ""}$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp })}`);
const px = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: priceDp(v) });
const qtyText = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 4 });
const field = "mt-1 w-full rounded-2xl border border-white/12 bg-black px-4 py-3 text-[15px] text-white placeholder:text-white/30 focus:border-white/30 focus:outline-none";

const CODE = "G4CMVQ"; // Stavros's Breakout affiliate code. Breakout credits the code typed at checkout; it has no code link.
const SIGN_UP = "https://portal.breakoutprop.com/buy-evaluation";

const NOTES: Record<string, string> = {
  balance: "Enter your balance as a number, as Breakout shows it. Add equity too if a trade is open.",
  shot: "That screenshot couldn't be used. Send a PNG or JPG.",
  start: "The funded balance should match the account size you picked.",
  plan: "Pick an account type and size.",
  exists: "You already have an account here.",
  sure: "Those numbers mean the account has hit a Breakout limit. If they are right, send them again and tick the box.",
  gone: "That trade is no longer available. Don't place it. If you already did, cancel it on Breakout.",
  changed: "The size changed since you opened this page. Use the new size below, and fix the order on Breakout if you placed it.",
  busy: "Something else was saved at the same moment. Check the page and try again.",
  twice: "You already recorded this trade. Make sure only one order is on Breakout.",
  qty: "Enter the size that filled.",
  bigger: "Your position is bigger than the card said. Reduce it to the card's size on Breakout.",
  toobig: "Your position is big enough to break a Breakout limit if it stops out. Reduce it to the card's size on Breakout now.",
  pnl: "Enter the result in dollars. Use a minus sign for a loss.",
  payout: "A payout can't be requested right now.",
  gross: `Enter the profit you withdrew. Your share has to be at least ${usd(RULES.minPayout, 0)}.`,
  open: "Close or cancel your open orders first.",
  closesure: "Tick the box to end this account.",
  ack: "Tick the box to continue.",
};
const OKS: Record<string, string> = {
  started: "Account added. Now confirm its balance.", balance: "Balance saved.",
  placed: "Recorded. Come back when it fills, or to see if it should be cancelled.", filled: "Recorded. Leave the stop and target in place.",
};

export default async function EvalsPage({ searchParams }: { searchParams: { e?: string; ok?: string } }) {
  const a = await getEvalAccess();
  if (!a) return null; // middleware sends signed-out visitors to sign-in
  if (!a.owner && !a.person) notFound();
  if (!a.allowed) return <Card><H>Not open yet</H><p className="text-[14px] text-white/60">Your invite is saved. This opens later.</p></Card>;
  const note = searchParams.e ? NOTES[searchParams.e] : null, ok = searchParams.ok ? OKS[searchParams.ok] : null;
  const banner = (note || ok) && (
    <p role="status" className={`rounded-2xl px-4 py-3 text-[14px] ${note ? "bg-[#ff687c]/10 text-[#ff8798]" : "bg-accent-green/10 text-accent-green"}`}>{note ?? ok}</p>
  );

  if (!a.owner && !a.person!.ack_at) return <>{banner}<Intro /></>;
  const acct = await getAccount(a.member.clerk_user_id);
  if (!acct) return <>{banner}<Setup owner={a.owner} /></>;

  const { state: st, cards, payouts } = await loadBook(acct);
  const working = cards.filter((c) => c.status === "placed" || c.status === "filled");
  const [offers, watch] = await Promise.all([getOffers(acct, st, cards), getWatch(cards)]);
  const sure = searchParams.e === "sure";

  if (acct.stage === "breached") return <>{banner}<Over st={st} /></>;
  if (acct.stage === "passed") return <>{banner}<Passed acct={acct} /></>;
  return (
    <>
      <PageTitle sub={acct.stage === "funded" ? "Funded account" : planOf(acct).name}>Today</PageTitle>
      {banner}
      <Status st={st} acct={acct} />
      {st.passReady && (
        <Card>
          <H>You reached the target</H>
          <p className="mb-4 text-[14px] text-white/65">Stop trading this account. Breakout will ask for ID checks and a signed agreement, then switch on the funded account.</p>
          <form action={markPassed}><Go kind="main">I passed</Go></form>
        </Card>
      )}
      {working.map((c) => <Working key={c.id} c={c} w={watch} sure={sure} tradeOpen={working.some((x) => x.id !== c.id && x.status === "filled")} />)}
      {(st.need === "start" || st.need === "balance") && <Balance first={st.need === "start"} sure={sure} tradeOpen={!st.flat} />}
      {(st.payoutReady || payouts.length > 0) && <Payouts st={st} acct={acct} payouts={payouts} />}
      {/* One order at a time: the next one is sized after this one is placed or skipped, so two can never share the same room. */}
      {offers.slice(0, 1).map((o) => <OfferCard key={o.signal_id} o={o} />)}
      {st.status === "OPEN" && !st.reason && offers.length === 0 && (
        <Card><H>No trade right now</H><p className="text-[14px] text-white/60">Nothing passes the rules at the moment. That is normal, and some days have none. Check back later.</p></Card>
      )}
      <Card>
        <More label="History and settings">
          <History cards={cards} />
          {st.need === "none" && <div className="mt-5"><Balance first={false} sure={sure} tradeOpen={!st.flat} bare /></div>}
          <form action={closeAccount} className="mt-5 space-y-3 border-t border-white/[0.07] pt-5">
            <label className="flex items-start gap-3 text-[13px] text-white/60"><input type="checkbox" name="sure" className="mt-1" /> End this account here. Do this if it was closed on Breakout or you want to start over.</label>
            <Go kind="quiet">End account</Go>
          </form>
        </More>
      </Card>
      <p className="text-center text-[12px] leading-relaxed text-white/35">
        Trade suggestions and account math only. You decide on and place every trade yourself. Evaluations can be failed and fees are not refunded.
        Moonbag is not affiliated with Breakout and does not promise a pass or a payout.
      </p>
    </>
  );
}

function Status({ st, acct }: { st: State; acct: AccountRow }) {
  const chip = st.status === "OPEN" ? "chip-up" : st.status === "DONE" ? "chip-wait" : "chip-down";
  const label = st.status === "OPEN" ? "Open" : st.status === "DONE" ? "Done for now" : "Locked";
  const progress = st.balance == null ? 0 : Math.max(0, Math.min(100, ((st.balance - acct.start_balance) / (st.target - acct.start_balance)) * 100));
  return (
    <Card>
      <H right={<span className={`chip ${chip}`}>{label}</span>}>Your account</H>
      <div className="fig text-[34px] font-bold tracking-tight">{usd(st.balance)}</div>
      {st.reason && <p className="mt-1 text-[14px] text-white/65">{st.reason}</p>}
      {acct.stage === "evaluation" && (
        <div className="mt-4">
          <div className="h-2 overflow-hidden rounded-full bg-white/[0.08]"><div className="h-full rounded-full bg-accent-green" style={{ width: `${progress}%` }} /></div>
          <div className="mt-1.5 flex justify-between text-[12px] text-white/45"><span>{usd(st.toTarget)} to go</span><span>Target {usd(st.target, 0)}</span></div>
        </div>
      )}
      <dl className="mt-4 grid grid-cols-2 gap-2">
        {([
          ["Room to today's limit", usd(st.roomDay), st.dailyFloor ? `Don't go below ${usd(st.dailyFloor)}` : ""],
          ["Room to the account limit", usd(st.roomFloor), `Don't go below ${usd(st.floor, 0)}`],
          ["At risk in your orders", usd(st.openWorst), `${st.working} of ${RULES.maxSlots} trades in use`],
          ["New day starts", when(st.resetsAt), "Today's limit resets"],
        ] as const).map(([k, v, s]) => (
          <div key={k} className="rounded-2xl bg-black/40 px-4 py-3">
            <dt className="text-[12px] text-white/45">{k}</dt><dd className="fig mt-0.5 text-[16px]">{v}</dd><dd className="text-[12px] text-white/40">{s}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function Row({ k, v, strong }: { k: string; v: React.ReactNode; strong?: boolean }) {
  return <div className="flex items-baseline justify-between gap-4 py-2"><dt className="text-[13px] text-white/50">{k}</dt><dd className={`fig text-right ${strong ? "text-[18px] font-semibold" : "text-[15px]"}`}>{v}</dd></div>;
}

function OfferCard({ o }: { o: Offer }) {
  const z = o.size, long = o.side === "long";
  return (
    <Card>
      <H right={<span className={`chip ${long ? "chip-up" : "chip-down"}`}>{long ? "Buy (long)" : "Sell (short)"}</span>}>{o.coin} limit order</H>
      <dl className="divide-y divide-white/[0.06]">
        <Row k="Limit price" v={px(z.entry)} strong />
        <Row k="Size" v={`${qtyText(z.qty)} ${o.coin}`} strong />
        <Row k="Stop-loss" v={px(z.stop)} strong />
        <Row k="Take-profit" v={px(z.tp)} strong />
        <Row k="You lose if it stops out, with fees" v={usd(z.riskUsd)} />
        <Row k="You make at the target, after fees" v={usd(z.winUsd)} />
        <Row k="Position value" v={usd(z.notional, 0)} />
        <Row k="Leverage Breakout applies" v={`${z.lev}x`} />
        <Row k="Good until" v={when(o.good_until)} />
      </dl>
      <p className="mt-3 text-[13px] text-white/60">{o.record}</p>
      <p className="mt-1 text-[12px] text-white/40">{z.why} {o.coin} was {px(o.price)} at the last update.</p>
      <p className="mt-4 rounded-2xl bg-black/40 px-4 py-3 text-[14px] text-white/80">Place this exact order in the Breakout Terminal with the stop-loss and take-profit attached.</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <form action={placeCard}><input type="hidden" name="signal_id" value={o.signal_id} /><input type="hidden" name="qty" value={z.qty} /><Go kind="main">I placed it</Go></form>
        <form action={skipCard}><input type="hidden" name="signal_id" value={o.signal_id} /><Go kind="quiet">Skip</Go></form>
      </div>
    </Card>
  );
}

function Working({ c, w, sure, tradeOpen }: { c: CardDb; w: Watch; sure: boolean; tradeOpen: boolean }) {
  const s = w[c.signal_id], expired = new Date(c.good_until).getTime() <= Date.now();
  const cancel = c.status === "placed" ? (expired ? "it has expired" : s?.cancel ?? null) : null;
  const touched = c.status === "placed" && s && ["filled", "won", "lost"].includes(s.status);
  const over = c.status === "filled" && s && ["won", "lost"].includes(s.status);
  return (
    <Card>
      <H right={<span className={`chip ${c.status === "filled" ? "chip-level" : "chip-wait"}`}>{c.status === "filled" ? "In the trade" : "Waiting to fill"}</span>}>{c.coin} {c.side}</H>
      {cancel && <p className="mb-3 rounded-2xl bg-[#ff687c]/10 px-4 py-3 text-[14px] text-[#ff8798]">If this order hasn&apos;t filled, cancel it on Breakout now: {cancel}.</p>}
      {touched && !cancel && <p className="mb-3 rounded-2xl bg-white/[0.06] px-4 py-3 text-[14px] text-white/80">The price reached your limit on our feed. Check Breakout to see if it filled.</p>}
      {over && <p className="mb-3 rounded-2xl bg-white/[0.06] px-4 py-3 text-[14px] text-white/80">This looks closed on our feed. Check Breakout, then record the result below.</p>}
      {c.status === "filled" && !c.bracket_ok && (
        <div className="mb-3 space-y-3 rounded-2xl bg-[#ff687c]/10 p-4">
          <p className="text-[14px] text-[#ff8798]">Add the stop now: stop-loss {px(c.stop)}, take-profit {px(c.tp)}.</p>
          <form action={bracketDone}><input type="hidden" name="card_id" value={c.id} /><Go>Both are on the order</Go></form>
        </div>
      )}
      {c.status === "filled" && (c.filled_qty ?? 0) > c.qty * 1.02 && (
        <div className="mb-3 space-y-3 rounded-2xl bg-[#ff687c]/10 p-4">
          <p className="text-[14px] text-[#ff8798]">Too big: the card said {qtyText(c.qty)} {c.coin}. Reduce the position on Breakout.</p>
          <form action={sizeFixed}><input type="hidden" name="card_id" value={c.id} /><Go>It&apos;s now {qtyText(c.qty)} {c.coin}</Go></form>
        </div>
      )}
      <dl className="grid grid-cols-2 gap-x-6">
        <Row k="Limit" v={px(c.entry)} /><Row k="Size" v={qtyText(c.filled_qty ?? c.qty)} /><Row k="Stop" v={px(c.stop)} /><Row k="Target" v={px(c.tp)} />
      </dl>
      {c.status === "placed" ? (
        <div className="mt-4 space-y-2">
          <More label="It filled">
            <form action={filledCard} className="space-y-3">
              <input type="hidden" name="card_id" value={c.id} />
              <label className="block text-[13px] text-white/60">Size that filled ({c.coin})<input name="qty" inputMode="decimal" required defaultValue={c.qty} className={field} /></label>
              <label className="flex items-start gap-3 text-[14px] text-white/75"><input type="checkbox" name="bracket" className="mt-1" /> The stop-loss and take-profit are both on the position</label>
              <Shot label="Screenshot showing size, stop and target" />
              <Go>Save fill</Go>
            </form>
          </More>
          <form action={cancelledCard} className="pt-2"><input type="hidden" name="card_id" value={c.id} /><Go kind="quiet">Not filled, I cancelled it on Breakout</Go></form>
        </div>
      ) : (
        <More label="It closed" className="mt-4" open={sure}>
          <form action={closedCard} className="space-y-3">
            <input type="hidden" name="card_id" value={c.id} />
            <label className="block text-[13px] text-white/60">Result in dollars, after fees (minus for a loss)<input name="pnl" inputMode="text" required placeholder="-270.00" className={field} /></label>
            <BalanceFields sure={sure} tradeOpen={tradeOpen} />
            <Go>Save result</Go>
          </form>
        </More>
      )}
    </Card>
  );
}

function Balance({ first, sure, tradeOpen, bare }: { first: boolean; sure: boolean; tradeOpen: boolean; bare?: boolean }) {
  const form = (
    <form action={sendBalance} className="space-y-3">
      <p className="text-[14px] text-white/60">Send a screenshot of your Breakout dashboard, or type the balance in. Never share your Breakout password here or anywhere.</p>
      <BalanceFields sure={sure} tradeOpen={tradeOpen} />
      <Go kind={bare ? "quiet" : "main"}>Confirm balance</Go>
    </form>
  );
  return bare ? <><H>Update balance</H>{form}</> : <Card><H>{first ? "Confirm your balance" : "Confirm today's balance"}</H>{form}</Card>;
}

function Payouts({ st, acct, payouts }: { st: State; acct: AccountRow; payouts: Payout[] }) {
  const open = payouts.find((p) => !p.received_at), got = payouts.filter((p) => p.received_at).reduce((s, p) => s + p.net, 0);
  return (
    <Card>
      <H right={st.payoutReady && !open ? <span className="chip chip-up">Payout ready</span> : undefined}>Payouts</H>
      {acct.fee_paid > 0 && <p className="mb-3 text-[14px] text-white/60">Received {usd(got)} for {usd(acct.fee_paid)} in fees.</p>}
      {open ? (
        <form action={payoutReceived} className="space-y-3">
          <p className="text-[14px] text-white/70">Waiting for {usd(open.net)}. Breakout says each approval can take up to 24 hours.</p>
          <input type="hidden" name="payout_id" value={open.id} /><Go>It arrived</Go>
        </form>
      ) : st.payoutReady && (
        <>
          <p className="text-[14px] text-white/75">Your share is {usd(st.payoutShare)}. On Breakout:</p>
          <ol className="my-3 list-decimal space-y-1 pl-5 text-[14px] text-white/65">
            <li>Check that you have no open positions or orders.</li><li>Request a Trading Withdrawal in the dashboard and wait for approval.</li>
            <li>Request the Breakout Payout to your own USDC (ERC-20) address. Check the address twice.</li><li>Come back and enter what you withdrew.</li>
          </ol>
          <form action={requestPayout} className="space-y-3">
            <label className="block text-[13px] text-white/60">Profit withdrawn, before the split<input name="gross" inputMode="decimal" required className={field} /></label>
            <BalanceFields sure={false} tradeOpen={false} />
            <Go kind="main">I requested it</Go>
          </form>
        </>
      )}
    </Card>
  );
}

function History({ cards }: { cards: CardDb[] }) {
  const done = cards.filter((c) => c.status === "closed");
  if (!done.length) return <p className="text-[13px] text-white/50">No finished trades yet.</p>;
  return (
    <ul className="divide-y divide-white/[0.06]">
      {done.slice(0, 30).map((c) => (
        <li key={c.id} className="flex items-center justify-between py-2.5 text-[14px]">
          <span>{c.coin} {c.side} <span className="text-white/40">· {when(c.closed_at)}</span></span>
          <span className={`fig ${(c.pnl ?? 0) >= 0 ? "text-accent-green" : "text-[#ff8798]"}`}>{usd(c.pnl)}</span>
        </li>
      ))}
    </ul>
  );
}

function Intro() {
  return (
    <Card>
      <PageTitle>Before you start</PageTitle>
      <ul className="space-y-3 text-[15px] leading-relaxed text-white/75">
        <li>You pay Breakout a fee for a practice account. Reach the profit target without hitting a loss limit and they give you a funded account. If you fail, the fee is gone.</li>
        <li>There are two limits. You can&apos;t lose more than 3% in one day, or fall more than 3% to 6% below where you started, depending on the account type. Open losses count.</li>
        <li>This app suggests an order and the exact size. You decide, and you place it yourself.</li>
        <li><strong className="text-white">Breakout&apos;s rules don&apos;t allow trading on someone else&apos;s ideas or signals, or several accounts from one household, device or internet connection.</strong> Using these suggestions can break those rules. Breakout could close your account, keep the fee and refuse a payout. Read their terms before you pay.</li>
      </ul>
      <form action={acceptIntro} className="mt-5 space-y-4">
        <label className="flex items-start gap-3 text-[14px] text-white/80"><input type="checkbox" name="ok" required className="mt-1" /> I understand the risk to my fee and my account, and I place every trade myself.</label>
        <Go kind="main">Continue</Go>
      </form>
    </Card>
  );
}

function Setup({ owner }: { owner: boolean }) {
  return (
    <>
      <PageTitle sub="Pick the account you have, or plan to buy, on Breakout.">Add your account</PageTitle>
      <Card>
        <form action={startAccount} className="space-y-5"><PlanPicker /><Go kind="main">Add account</Go></form>
        {owner && <p className="mt-4 text-[13px] text-white/50">10K-2 stays on the desk. Add only a different account here, so no order is counted twice.</p>}
      </Card>
      <Card>
        <p className="text-[15px] text-white/80">Don&apos;t have an account? <a href={SIGN_UP} target="_blank" rel="noreferrer" className="font-semibold text-white underline underline-offset-4">Sign up here</a></p>
        {/* The owner's own code can't be used on the owner's own purchase (Breakout affiliate terms 11.1), so it is not shown to the owner as an offer. */}
        {owner
          ? <p className="mt-2 text-[13px] text-white/50">Family sees your code {CODE} here. Breakout doesn&apos;t allow you to use it on your own purchase.</p>
          : <p className="mt-2 text-[14px] text-white/65">Enter code <strong className="fig select-all text-white">{CODE}</strong> at checkout for 5% off your first order, and check that it shows before you pay. The owner of this app earns a commission from Breakout when you use it.</p>}
      </Card>
    </>
  );
}

function Passed({ acct }: { acct: AccountRow }) {
  const p = planOf(acct);
  return (
    <Card>
      <PageTitle>You passed</PageTitle>
      <ol className="list-decimal space-y-2 pl-5 text-[15px] text-white/75"><li>Finish Breakout&apos;s ID check.</li><li>Read and sign their Funded Trader Agreement. Check that the total loss limit is {p.maxDdPct}%, because this app sizes trades from that.</li><li>Wait until the funded account shows in your dashboard, then confirm its balance here.</li></ol>
      <form action={startFunded} className="mt-5 space-y-3"><BalanceFields sure={false} tradeOpen={false} /><Go kind="main">My funded account is on</Go></form>
    </Card>
  );
}

function Over({ st }: { st: State }) {
  return (
    <Card>
      <PageTitle>This account is over</PageTitle>
      <p className="mb-5 text-[15px] text-white/70">{st.reason} No more trades will be shown for it.</p>
      <form action={closeAccount} className="space-y-3">
        <label className="flex items-start gap-3 text-[14px] text-white/75"><input type="checkbox" name="sure" required className="mt-1" /> Any orders left on Breakout are cancelled</label>
        <Go>Put it away</Go>
      </form>
    </Card>
  );
}
