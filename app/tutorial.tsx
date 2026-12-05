"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import type { Camp } from "@/lib/camps";
import { CAMPS_PER_PAGE } from "@/lib/camps";

const TUTORIAL_KEY = "campalert.tutorial.v1";

type ViewMode = "list" | "calendar";

type Props = {
  camps: Camp[];
  query: string;
  showFilters: boolean;
  explicitFilterCount: number;
  organizer: string;
  bookmarkedIds: string[];
  view: ViewMode;
  selectedDay: string | null;
  onRemoveBookmarks: (ids: string[]) => void;
  onResetFilters: () => void;
  onSetView: (view: ViewMode) => void;
  onSetShowFilters: (open: boolean) => void;
  onFocusMonth: (iso: string) => void;
  onRevealCamp: (id: string) => void;
};

type StepState = {
  query: string;
  showFilters: boolean;
  explicitFilterCount: number;
  organizer: string;
  bookmarkedIds: string[];
  view: ViewMode;
  selectedDay: string | null;
};

type Sample = { first: Camp; second: Camp; start: string; end: string };

type Step = {
  id: string;
  title: string;
  body: string;
  /** ปุ่มที่ผู้ใช้ต้องกดเองสำหรับขั้นที่เป็นการเล่าเรื่อง */
  manualLabel?: string;
  /** ต้องมีการกดของจริงในขั้นนี้ ไม่ใช่แค่เงื่อนไขบังเอิญเป็นจริงอยู่แล้ว */
  requiresClick?: boolean;
  done?: (state: StepState, sample: Sample | null) => boolean;
};

const STEPS: Step[] = [
  {
    id: "intro",
    title: "เว็บนี้คืออะไร",
    body: "ค่ายไหนดี รวมค่ายที่ยังเปิดรับสมัครจาก CAMPHUB ไว้ที่เดียว แต่ละค่ายมีลิงก์กลับไปหน้าต้นฉบับให้กดสมัครเอง\n\nเว็บมีสามระบบหลัก ตัวกรองแบบเดียวกับหน้า search ของ CAMPHUB ที่เราเพิ่มผู้จัดเข้ามาว่าเป็นมหาวิทยาลัยหรือมูลนิธิ, ปฏิทินที่โชว์วันจัดจริงและเตือนวันที่ค่ายชนกัน, กับการแจ้งเตือนผ่าน Discord\n\nเดี๋ยวพาไล่กดทีละอัน ปุ่มที่ให้กดจะมีวงสีเขียว ๆ ส่วนอื่นล็อกไว้ก่อน ขั้นไหนไม่อยากลองกด ข้ามขั้นนี้ ได้เลย หรือจะกด ข้ามทั้งหมด ก็ได้ ถ้ายังไม่สะดวกกด ✕ พักไว้ก่อน กลับมาทำต่อทีหลังได้ตลอด",
    manualLabel: "เริ่มเลย",
  },
  {
    id: "search",
    title: "ระบบค้นหา",
    body: "ช่องนี้หาได้ทั้งชื่อค่าย สายการเรียน จังหวัด หรือชื่อผู้จัด พิมพ์อะไรสักคำแล้วรายการด้านล่างจะกรองให้ทันที\n\nลองพิมพ์ดูครับ เช่น แพทย์ หรือ กรุงเทพ",
    done: (state) => state.query.trim().length > 0,
  },
  {
    id: "advanced",
    title: "ตัวกรองแบบ CAMPHUB",
    body: "ปุ่มนี้เปิดแผงตัวกรองที่ยกโครงมาจากหน้า search ของ CAMPHUB ข้างในมีรูปแบบกิจกรรม หมวดสาขา ระดับชั้นที่เลือกหลายอันได้ จังหวัด ค่าใช้จ่าย มหาวิทยาลัย ผู้จัด และคุณสมบัติเพิ่มเติม\n\nลองกดเปิดดูครับ",
    done: (state) => state.showFilters,
  },
  {
    id: "organizer",
    title: "จุดที่เราเพิ่มเอง: ผู้จัด",
    body: "CAMPHUB บอกชื่อผู้จัดไว้ แต่ไม่ได้แยกว่าเป็นใคร เราก็เลยเพิ่มตัวกรองนี้ให้เห็นว่าใครจัด มหาวิทยาลัย มูลนิธิ หรืออื่น ๆ\n\nลองเลือกสักอย่างในช่องผู้จัดครับ",
    requiresClick: true,
    done: (state) => state.organizer !== "all",
  },
  {
    id: "reset",
    title: "ล้างตัวกรอง",
    body: "ถ้าเลือกจนผลลัพธ์แคบเกินไป ปุ่ม ทั้งหมด จะล้างตัวกรองทุกอันแล้วกลับไปเริ่มใหม่\n\nลองกดดูครับ",
    requiresClick: true,
    done: (state) => state.explicitFilterCount === 0,
  },
  {
    id: "apply",
    title: "ดูผลลัพธ์",
    body: "กดปุ่มนี้แล้วแผงตัวกรองจะย่อกลับ เหลือรายการค่ายที่ผ่านเงื่อนไขพร้อมจำนวนที่เจอ\n\nลองกดดูครับ",
    requiresClick: true,
    done: (state) => !state.showFilters,
  },
  {
    id: "bookmark",
    title: "มาร์กค่ายที่สนใจ",
    body: "การ์ดค่ายทุกใบมีดาว ☆ ไว้เก็บค่ายที่สนใจ ค่ายที่มาร์กจะขึ้นในปฏิทินและถูกใช้ส่งแจ้งเตือน\n\nสองค่ายนี้วันจัดชนกันพอดี ลองกดดาวให้ครบทั้งสองใบครับ",
    requiresClick: true,
    done: (state, sample) =>
      Boolean(
        sample &&
          state.bookmarkedIds.includes(sample.first.id) &&
          state.bookmarkedIds.includes(sample.second.id),
      ),
  },
  {
    id: "calendar",
    title: "ปฏิทินวันจัดค่าย",
    body: "สลับไปมุมมองปฏิทินได้เลย ปฏิทินใช้ วันจัดจริง ของค่าย ไม่ใช่วันปิดรับสมัคร แต่ละวันบอกจำนวนค่าย ถ้ากรองอยู่ วันที่มีค่ายตรงตัวกรองจะเป็นสีเขียว ค่ายที่มาร์กไว้เป็นสีเหลือง\n\nลองกดสลับดูครับ",
    done: (state) => state.view === "calendar",
  },
  {
    id: "clash",
    title: "ค่ายที่วันจัดชนกัน",
    body: "เพราะมาร์กไว้สองค่ายที่จัดวันเดียวกัน วันนั้นจึงขึ้นสีแดง และในรายการด้านล่างมีป้ายบอกช่วงที่ชนกัน\n\nลองกดช่องสีแดงดูครับ",
    done: (state, sample) => Boolean(sample && state.selectedDay === sample.start),
  },
  {
    id: "discord",
    title: "แจ้งเตือนเข้า Discord",
    body: "ระบบสุดท้ายคือแจ้งเตือน กดเข้าสู่ระบบ Discord ที่มุมขวาบนก่อน จากนั้นไปที่หน้าตั้งค่า เลือกสายที่สนใจกับจำนวนวันแจ้งล่วงหน้า บอทจะทักไปเมื่อมีค่ายใหม่ตรงสาย หรือใกล้วันจัดค่ายที่มาร์กไว้\n\nค่ายตัวอย่างที่เพิ่งมาร์กไปเราเก็บคืนให้แล้ว ไม่ต้องกลัวว่าจะค้างในรายการ",
    manualLabel: "จบการแนะนำ",
  },
];

const CLASH_INDEX = STEPS.findIndex((item) => item.id === "clash");

type Saved = { step: number; done: boolean; closed: boolean };

function readSaved(): Saved | null {
  try {
    const raw = window.localStorage.getItem(TUTORIAL_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Saved>;
    return {
      step: typeof parsed.step === "number" ? Math.max(0, parsed.step) : 0,
      done: Boolean(parsed.done),
      closed: Boolean(parsed.closed),
    };
  } catch {
    return null;
  }
}

function writeSaved(value: Saved) {
  try {
    window.localStorage.setItem(TUTORIAL_KEY, JSON.stringify(value));
  } catch {
    // โหมดส่วนตัวบางตัวเขียนไม่ได้ ไม่เป็นไร ทัวร์ยังใช้ได้ในหน้านี้
  }
}

function daysInclusive(start: string, end: string) {
  return Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1;
}

// เลือกคู่ค่ายตัวอย่างที่วันจัดทับกัน โดยเอาเหตุการณ์สั้น ๆ ก่อน
// (ค่ายประกวดที่กินเวลาหลายเดือนจะทับกับทุกอย่าง เลยไม่เหมาะเอามาสาธิต)
function pickSample(camps: Camp[], saved: Set<string>): Sample | null {
  const dated = camps.filter(
    (camp) => camp.startDate && camp.endDate && camp.startDate <= camp.endDate,
  );

  // หน้ารายการแบ่งหน้าละ CAMPS_PER_PAGE ค่าย ถ้าคู่ตัวอย่างอยู่คนละหน้า
  // ผู้ใช้จะกดดาวไม่เจอ เลยให้คะแนนเพิ่มเป็นตัวเลือกสุดท้าย
  const pageOf = new Map(
    camps.map((camp, index) => [camp.id, Math.floor(index / CAMPS_PER_PAGE)]),
  );

  let best: Sample | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let i = 0; i < dated.length; i += 1) {
    for (let j = i + 1; j < dated.length; j += 1) {
      const a = dated[i];
      const b = dated[j];
      const start = a.startDate! > b.startDate! ? a.startDate! : b.startDate!;
      const end = a.endDate! < b.endDate! ? a.endDate! : b.endDate!;
      if (start > end) continue;

      const score =
        daysInclusive(a.startDate!, a.endDate!) +
        daysInclusive(b.startDate!, b.endDate!) +
        (pageOf.get(a.id) !== pageOf.get(b.id) ? 50 : 0) +
        (saved.has(a.id) ? 100 : 0) +
        (saved.has(b.id) ? 100 : 0);

      if (score < bestScore) {
        bestScore = score;
        best = { first: a, second: b, start, end };
      }
    }
  }

  return best;
}

function targetFor(stepId: string, state: StepState, sample: Sample | null) {
  switch (stepId) {
    case "search":
      return '[data-tour="search"]';
    case "advanced":
      return '[data-tour="advanced"]';
    case "organizer":
      return '[data-tour="organizer"]';
    case "reset":
      return '[data-tour="reset"]';
    case "apply":
      return '[data-tour="apply"]';
    case "bookmark": {
      if (!sample) return null;
      const firstSaved = state.bookmarkedIds.includes(sample.first.id);
      const secondSaved = state.bookmarkedIds.includes(sample.second.id);
      if (firstSaved && secondSaved) return null;
      if (firstSaved) return `[data-tour-bookmark="${sample.second.id}"]`;
      return `[data-tour-bookmark="${sample.first.id}"]`;
    }
    case "calendar":
      return '[data-tour="calendar"]';
    case "clash":
      return sample ? `[data-tour-day="${sample.start}"]` : null;
    default:
      return null;
  }
}

type Rect = { top: number; left: number; width: number; height: number };

export default function Tutorial({
  camps,
  query,
  showFilters,
  explicitFilterCount,
  organizer,
  bookmarkedIds,
  view,
  selectedDay,
  onRemoveBookmarks,
  onResetFilters,
  onSetView,
  onSetShowFilters,
  onFocusMonth,
  onRevealCamp,
}: Props) {
  // ให้ prerender กับ render แรกตรงกัน (ฝั่งเซิร์ฟเวอร์ไม่รู้ค่า localStorage)
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(() => {
    if (typeof window === "undefined") return 0;
    const saved = readSaved();
    return saved && !saved.done ? Math.min(saved.step, STEPS.length) : 0;
  });
  const [finished, setFinished] = useState(() => {
    if (typeof window === "undefined") return false;
    return Boolean(readSaved()?.done);
  });
  const [clickedStep, setClickedStep] = useState<string | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);

  // ครั้งแรกที่เข้าหน้า การแนะนำเป็นเรื่องสมัครใจ: ถามก่อนว่าจะให้พาไหม
  // ยังไม่เคยเลือกอะไรเลย (readSaved() เป็น null) จึงค่อยถาม
  const [ask, setAsk] = useState(() => {
    if (typeof window === "undefined") return false;
    return readSaved() === null;
  });

  const cardRef = useRef<HTMLElement | null>(null);
  // ค่ายที่ผู้ใช้เพิ่งมาร์กช่วงทัวร์ เก็บไว้ล้างคืนตอนไปขั้นถัดไป
  const demoIdsRef = useRef<Set<string>>(new Set());
  const preparedRef = useRef<number | null>(null);

  // จำค่ายที่มาร์กไว้ก่อนเริ่ม เพื่อไม่ไปแตะของเดิมของผู้ใช้
  const [initialBookmarks] = useState(() => new Set(bookmarkedIds));
  const sample = useMemo(() => pickSample(camps, initialBookmarks), [camps, initialBookmarks]);

  const state: StepState = {
    query,
    showFilters,
    explicitFilterCount,
    organizer,
    bookmarkedIds,
    view,
    selectedDay,
  };

  const current = step < STEPS.length ? STEPS[step] : null;
  const targetSelector = current ? targetFor(current.id, state, sample) : null;
  const currentDone = Boolean(
    current &&
      !finished &&
      current.done?.(state, sample) &&
      (!current.requiresClick || clickedStep === current.id),
  );

  const save = useCallback((nextStep: number, done: boolean, closed: boolean) => {
    writeSaved({ step: nextStep, done, closed });
  }, []);

  // คืนค่ายตัวอย่างที่ผู้ใช้มาร์กระหว่างทัวร์
  const clearDemo = useCallback(() => {
    const demo = [...demoIdsRef.current];
    demoIdsRef.current.clear();
    if (demo.length > 0) onRemoveBookmarks(demo);
  }, [onRemoveBookmarks]);

  // ใช้ทั้งตอนทำขั้นนี้สำเร็จและตอนกดข้ามขั้น
  const advance = useCallback(() => {
    setClickedStep(null);

    let next = step + 1;

    // ขั้นวันชนกันต้องมีค่ายตัวอย่างมาร์กครบสองใบ ถ้าข้ามขั้นมาร์กมาก็ข้ามขั้นนี้ไปด้วย
    if (STEPS[next]?.id === "clash") {
      const bothSaved = Boolean(
        sample &&
          bookmarkedIds.includes(sample.first.id) &&
          bookmarkedIds.includes(sample.second.id),
      );
      if (!bothSaved) next += 1;
    }

    // เลยขั้นวันชนกันไปแล้ว คืนค่ายตัวอย่างให้ผู้ใช้
    if (next > CLASH_INDEX) clearDemo();

    if (next >= STEPS.length) {
      setFinished(true);
      setStep(STEPS.length);
      save(STEPS.length, true, false);
      return;
    }

    setStep(next);
    save(next, false, false);
  }, [step, sample, bookmarkedIds, save, clearDemo]);

  // ข้ามทั้งหมด: ถือว่าจบทัวร์ ไม่เด้งถามอีก แต่ยังเปิดดูใหม่ได้จากปุ่มมุมขวาล่าง
  const skipAll = useCallback(() => {
    clearDemo();
    setClickedStep(null);
    setFinished(true);
    setStep(STEPS.length);
    setOpen(false);
    save(STEPS.length, true, true);
  }, [save, clearDemo]);

  const close = useCallback(() => {
    setOpen(false);
    save(step, finished, true);
  }, [save, step, finished]);

  const restart = useCallback(() => {
    clearDemo();
    preparedRef.current = null;
    setStep(0);
    setFinished(false);
    setClickedStep(null);
    setOpen(true);
    save(0, false, false);
  }, [save, clearDemo]);

  // เริ่มดูคำแนะนำ (ทั้งจากปุ่มถามครั้งแรกและปุ่มมุมขวาล่าง)
  const startTutorial = useCallback(() => {
    preparedRef.current = null;
    setClickedStep(null);
    setAsk(false);
    setOpen(true);
    // บอกป๊อปอัปอื่นว่าตอบคำถามแล้ว (จอมือถือใช้เลื่อนป๊อปอัปบอทขึ้นมา)
    window.dispatchEvent(new Event("campalert:tutorial-answered"));
  }, []);

  // เลือกข้าม: จำไว้ไม่ถามซ้ำ แต่ยังเปิดดูเองได้ตลอดจากปุ่มมุมขวาล่าง
  const skipTutorial = useCallback(() => {
    setAsk(false);
    save(step, finished, true);
    window.dispatchEvent(new Event("campalert:tutorial-answered"));
  }, [save, step, finished]);

  // เตรียมหน้าจอให้ตรงกับขั้น เช่น ล้างตัวกรองก่อนให้มาร์กค่ายตัวอย่าง
  useEffect(() => {
    if (!open || finished) return;
    if (preparedRef.current === step) return;
    const id = STEPS[step]?.id;
    if (!id) return;
    preparedRef.current = step;

    // ขั้นที่อยู่ในแผงตัวกรอง ต้องมั่นใจว่าแผงกางอยู่ (เผื่อผู้ใช้ปิดไว้ก่อนกลับมาทำต่อ)
    if (id === "organizer" || id === "reset" || id === "apply") {
      onSetShowFilters(true);
    }
    if (id === "bookmark") {
      // เผื่อข้ามขั้นดูผลลัพธ์มา แผงตัวกรองยังกางอยู่
      onSetShowFilters(false);
      onResetFilters();
      onSetView("list");
    }
    if (id === "calendar") {
      onSetView("list");
      if (sample) onFocusMonth(sample.start);
    }
    if (id === "clash") {
      if (sample) onFocusMonth(sample.start);
      onSetView("calendar");
    }
  }, [open, finished, step, sample, onResetFilters, onSetView, onSetShowFilters, onFocusMonth]);

  // ปุ่มดาวของค่ายตัวอย่างอาจอยู่คนละหน้า ถ้ายังไม่ถูกเรนเดอร์ให้กระโดดไปหน้านั้น
  // หน่วงนิดหนึ่งให้ผลจากการล้างตัวกรอง (ที่ทำให้กลับหน้า 1) ทำงานจบก่อน
  useEffect(() => {
    if (!open || finished || !targetSelector) return;
    if (!targetSelector.startsWith('[data-tour-bookmark="')) return;

    const timer = window.setTimeout(() => {
      if (document.querySelector(targetSelector)) return;
      const id = targetSelector.slice('[data-tour-bookmark="'.length, -2);
      if (id) onRevealCamp(id);
    }, 80);

    return () => window.clearTimeout(timer);
  }, [open, finished, targetSelector, onRevealCamp]);

  // ตามตำแหน่งปุ่มเป้าหมายทุกเฟรม รองรับการเลื่อนจอและแผงที่กางออก
  useEffect(() => {
    if (!open) return;

    let frame = 0;
    let scrolled = false;

    const tick = () => {
      const node = targetSelector
        ? document.querySelector<HTMLElement>(targetSelector)
        : null;

      if (node && !scrolled) {
        scrolled = true;
        // วางเป้าหมายไว้ค่อนไปทางบนของจอ (~24%) เพื่อไม่ให้การ์ดทัวร์ที่อยู่มุมขวาล่างบัง
        const box = node.getBoundingClientRect();
        const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollBy({
          top: box.top + box.height / 2 - window.innerHeight * 0.24,
          behavior: reduceMotion ? "auto" : "smooth",
        });
      }

      const next = node ? node.getBoundingClientRect() : null;
      setRect((prev) => {
        if (!next) return prev === null ? prev : null;
        if (
          prev &&
          Math.abs(prev.top - next.top) < 0.5 &&
          Math.abs(prev.left - next.left) < 0.5 &&
          Math.abs(prev.width - next.width) < 0.5 &&
          Math.abs(prev.height - next.height) < 0.5
        ) {
          return prev;
        }
        return { top: next.top, left: next.left, width: next.width, height: next.height };
      });

      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [open, targetSelector]);

  // เว้นที่ด้านล่างของหน้าไว้ระหว่างทัวร์ ให้ทุกเป้าหมายเลื่อนขึ้นมาพ้นการ์ดได้เสมอ
  useEffect(() => {
    if (!open || finished) return;
    const previous = document.body.style.paddingBottom;
    document.body.style.paddingBottom = "55vh";
    return () => {
      document.body.style.paddingBottom = previous;
    };
  }, [open, finished]);

  // ระหว่างทัวร์ให้กดได้แค่ปุ่มที่แนะนำ (การ์ดกับปุ่มเป้าหมายเท่านั้น)
  useEffect(() => {
    if (!open || finished) return;

    const insideAllowed = (node: Element | null) => {
      if (!node) return false;
      if (cardRef.current?.contains(node)) return true;
      if (!targetSelector) return false;
      const target = document.querySelector(targetSelector);
      return Boolean(target && target.contains(node));
    };

    const onClick = (event: MouseEvent) => {
      const node = event.target instanceof Element ? event.target : null;
      if (node && cardRef.current?.contains(node)) return;

      const target = targetSelector ? document.querySelector(targetSelector) : null;
      if (node && target && target.contains(node)) {
        const star = node.closest("[data-tour-bookmark]");
        const id = star?.getAttribute("data-tour-bookmark");
        if (id && !bookmarkedIds.includes(id)) demoIdsRef.current.add(id);
        if (current) setClickedStep(current.id);
        return;
      }

      event.preventDefault();
      event.stopPropagation();
    };

    const onPointer = (event: Event) => {
      const node = event.target instanceof Element ? event.target : null;
      if (insideAllowed(node)) return;
      event.preventDefault();
      event.stopPropagation();
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };

    document.addEventListener("click", onClick, true);
    document.addEventListener("pointerdown", onPointer, true);
    document.addEventListener("mousedown", onPointer, true);
    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("pointerdown", onPointer, true);
      document.removeEventListener("mousedown", onPointer, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, finished, targetSelector, current, bookmarkedIds, close]);

  // ทำตามขั้นนี้แล้ว โชว์ติ๊กถูกแป๊บหนึ่งก่อนเลื่อนไปขั้นถัดไป
  useEffect(() => {
    if (!open || finished || !current || !currentDone) return;
    const timer = setTimeout(advance, 900);
    return () => clearTimeout(timer);
  }, [open, finished, current, currentDone, advance]);

  // การ์ดอยู่จุดเดียวตลอดทุกขั้น (มุมขวาล่าง) ไม่กระโดดไปมาตามปุ่มเป้าหมาย
  const cardStyle: CSSProperties = { bottom: 16, right: 16 };

  if (!mounted) return null;

  if (!open) {
    if (ask) {
      return (
        <div className="fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] max-w-sm animate-rise rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-white dark:bg-night-card p-4 shadow-[0_24px_70px_-20px_rgba(11,40,24,0.28)]">
          <div className="flex items-start justify-between gap-3">
            <span className="flex items-center gap-2.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-base text-white">
                🎓
              </span>
              <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                อยากให้พาแนะนำเว็บไหม?
              </span>
            </span>
            <button
              type="button"
              onClick={skipTutorial}
              aria-label="ข้ามคำแนะนำ"
              className="rounded-full p-1 text-zinc-400 dark:text-zinc-400 transition hover:bg-zinc-100 dark:hover:bg-night-raised hover:text-zinc-700 dark:hover:text-zinc-200"
            >
              ✕
            </button>
          </div>

          <p className="mt-2.5 text-xs leading-5 text-zinc-600 dark:text-zinc-300">
            10 ขั้นสั้น ๆ พาไล่ดูตัวกรอง ปฏิทิน และการแจ้งเตือน Discord
            ระหว่างแนะนำจะกดได้เฉพาะปุ่มที่ชี้ไว้ ใช้เวลาไม่ถึงสองนาที
            หรือจะลองกดใช้เองก่อนแล้วค่อยกลับมาดูทีหลังก็ได้
          </p>

          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={startTutorial}
              className="flex-1 rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.98]"
            >
              พาแนะนำหน่อย
            </button>
            <button
              type="button"
              onClick={skipTutorial}
              className="rounded-full border border-zinc-200 dark:border-night-line px-4 py-2 text-sm font-medium text-zinc-600 dark:text-zinc-300 transition hover:border-zinc-400 dark:hover:border-emerald-500 hover:text-zinc-900 dark:hover:text-zinc-100 active:scale-[0.98]"
            >
              ข้ามไปก่อน
            </button>
          </div>
        </div>
      );
    }

    // ข้อความบนปุ่ม ใช้ทั้งเป็น aria-label ตอนมือถือที่ซ่อนข้อความเหลือแต่ไอคอน
    const resumeLabel = finished
      ? "ดูแนะนำเว็บอีกครั้ง"
      : step > 0 && step < STEPS.length
        ? `ทำต่อ ขั้น ${step + 1}/${STEPS.length}`
        : "รู้จักเว็บนี้";

    return (
      <button
        type="button"
        onClick={startTutorial}
        aria-label={resumeLabel}
        title={resumeLabel}
        className="fixed bottom-4 right-4 z-50 flex items-center gap-2.5 rounded-full bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-900/20 transition hover:-translate-y-0.5 hover:bg-emerald-700 hover:shadow-xl active:translate-y-0"
      >
        <span className="flex size-6 items-center justify-center rounded-full bg-white/20 text-xs">
          🎓
        </span>
        {/* มือถือเหลือแต่ไอคอน จะได้ไม่บังปุ่มเลื่อนหน้าด้านหลัง */}
        <span className="hidden sm:inline">{resumeLabel}</span>
      </button>
    );
  }

  const hole = rect
    ? {
        top: rect.top - 10,
        left: rect.left - 10,
        width: rect.width + 20,
        height: rect.height + 20,
      }
    : null;

  return (
    <>
      {!finished ? (
        hole ? (
          <div
            className="pointer-events-none fixed z-[60] animate-fade rounded-xl"
            style={{
              top: hole.top,
              left: hole.left,
              width: hole.width,
              height: hole.height,
              // เงาแผ่ครอบทั้งจอ เว้นรูปร่างของกรอบไว้เท่านั้น
              // จุดสว่างจึงเท่ากับกรอบสีเขียวเป๊ะ ทั้งขนาดและมุมโค้ง
              boxShadow: "0 0 0 9999px rgba(9, 9, 11, 0.66)",
            }}
          >
            {currentDone ? (
              <div className="absolute inset-0 rounded-xl border-2 border-emerald-400/80" />
            ) : (
              <div className="absolute inset-0 animate-glow rounded-xl border-2" />
            )}
          </div>
        ) : (
          <div className="pointer-events-none fixed inset-0 z-[60] animate-fade bg-zinc-950/66" />
        )
      ) : null}

      {/* สูงคงที่ทุกขั้น ข้อความยาวสั้นต่างกันแค่เลื่อนในกรอบ การ์ดจึงไม่ขยับ */}
      <aside
        key={finished ? "done" : `step-${step}`}
        ref={cardRef}
        style={cardStyle}
        className="animate-tour-in fixed z-[70] flex h-[28rem] max-h-[calc(100vh-2rem)] w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden rounded-2xl border border-white/70 dark:border-night-line-strong bg-white/95 dark:bg-night-card/95 shadow-[0_24px_70px_-20px_rgba(0,0,0,0.5)] backdrop-blur-md"
      >
        <div className="relative shrink-0 overflow-hidden border-b border-emerald-100 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/40 px-4 pb-3 pt-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-lg text-white">
                🎓
              </span>
              <div>
                <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">มีอะไรในค่ายไหนดี</p>
                <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                  {finished
                    ? "ครบทุกขั้นแล้ว"
                    : `ขั้น ${Math.min(step + 1, STEPS.length)} จาก ${STEPS.length}`}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {!finished && step < STEPS.length - 1 ? (
                <button
                  type="button"
                  onClick={skipAll}
                  className="rounded-full px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 transition hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
                >
                  ข้ามทั้งหมด
                </button>
              ) : null}
              <button
                type="button"
                onClick={close}
                aria-label="พักการแนะนำไว้ก่อน"
                title="พักไว้ก่อน กลับมาทำต่อได้"
                className="rounded-full p-1 text-zinc-400 dark:text-zinc-400 transition hover:bg-zinc-100 dark:hover:bg-night-raised hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                ✕
              </button>
            </div>
          </div>

          <div className="mt-3 flex gap-1.5">
            {STEPS.map((item, index) => (
              <span
                key={item.id}
                className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
                  finished || index < step
                    ? "bg-emerald-500"
                    : index === step
                      ? "bg-emerald-300"
                      : "bg-zinc-200 dark:bg-zinc-700"
                }`}
              />
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          {finished ? (
            <div className="space-y-3">
              <p className="text-sm text-zinc-700 dark:text-zinc-300">
                🎉 ครบทุกขั้นแล้ว ตอนนี้เว็บพร้อมใช้จริง
              </p>
              <ul className="space-y-1.5 text-sm text-zinc-600 dark:text-zinc-300">
                <li>· ตัวกรองแบบ CAMPHUB เพิ่มผู้จัดว่าเป็นมหาวิทยาลัยหรือมูลนิธิ</li>
                <li>· มาร์กค่ายไว้ดูในปฏิทิน วันที่ค่ายชนกันขึ้นสีแดง</li>
                <li>· เปิดแจ้งเตือน Discord ได้ที่หน้าตั้งค่า หรือพิมพ์ /settings ใน Discord</li>
                <li>· ข้อมูลรีเฟรชวันละครั้งจาก CAMPHUB</li>
              </ul>
              <button
                type="button"
                onClick={restart}
                className="w-full rounded-full bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.98]"
              >
                เริ่มแนะนำใหม่
              </button>
            </div>
          ) : currentDone ? (
            <div className="flex flex-col items-center gap-3 py-6">
              <span className="relative flex size-14 items-center justify-center">
                <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400/30" />
                <span className="animate-check relative flex size-14 items-center justify-center rounded-full bg-emerald-600 text-2xl text-white shadow-lg shadow-emerald-600/30">
                  ✓
                </span>
              </span>
              <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">ลองแล้ว ไปขั้นถัดไป...</p>
            </div>
          ) : current ? (
            <div className="space-y-3">
              <p className="text-[15px] font-semibold text-zinc-900 dark:text-zinc-100">{current.title}</p>
              <p className="whitespace-pre-line text-sm leading-6 text-zinc-600 dark:text-zinc-300">
                {current.body}
              </p>
            </div>
          ) : null}
        </div>

        {!finished && !currentDone ? (
          <div className="shrink-0 border-t border-zinc-100 dark:border-night-raised bg-zinc-50/70 dark:bg-night-card px-4 py-2.5">
            {current?.manualLabel ? (
              // ปุ่มเล่าเรื่องอยู่ช่องล่างที่ติดกับกรอบ ไม่ต้องเลื่อนหาภายในการ์ด
              <button
                type="button"
                onClick={advance}
                className="w-full rounded-full bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.98]"
              >
                {current.manualLabel}
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="size-1.5 shrink-0 animate-hint rounded-full bg-emerald-500" />
                <p className="min-w-0 flex-1 text-xs text-zinc-500 dark:text-zinc-400">
                  กดปุ่มที่วงสีเขียวไว้ แล้วติ๊กถูกจะขึ้นเอง
                </p>
                <button
                  type="button"
                  onClick={advance}
                  className="shrink-0 rounded-full border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-night-card px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 transition hover:border-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 active:scale-[0.98]"
                >
                  ข้ามขั้นนี้ ›
                </button>
              </div>
            )}
          </div>
        ) : null}
      </aside>
    </>
  );
}
