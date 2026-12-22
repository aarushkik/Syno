"use client";
import { useEffect, type RefObject } from "react";

const compact = (text: string) => text.replace(/\s+/g, "");

/** Finds text inside an element, ignoring spaces and line breaks. */
function findRange(root: HTMLElement, wanted: string): Range | null {
  const places: [Text, number][] = [];
  let all = "";
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    for (let i = 0; i < node.data.length; i++)
      if (!/\s/.test(node.data[i]!)) {
        all += node.data[i];
        places.push([node, i]);
      }
  }
  const start = wanted ? all.indexOf(wanted) : -1;
  if (start < 0) return null;
  const range = document.createRange();
  range.setStart(...places[start]!);
  const [endNode, endAt] = places[start + wanted.length - 1]!;
  range.setEnd(endNode, endAt + 1);
  return range;
}

/** Colors pinned passages like a highlighter, without changing the page's text. */
export function usePinHighlight(ref: RefObject<HTMLElement | null>, content: string, pins: string[]) {
  const key = JSON.stringify(pins);
  useEffect(() => {
    const root = ref.current;
    if (!root || !pins.length || !("highlights" in CSS)) return;
    const highlight = CSS.highlights.get("pinned") ?? new Highlight();
    CSS.highlights.set("pinned", highlight);
    const ranges = pins.flatMap((pin) => {
      if (pin === content) {
        const range = document.createRange();
        range.selectNodeContents(root);
        return [range];
      }
      return findRange(root, compact(pin)) ?? [];
    });
    for (const range of ranges) highlight.add(range);
    return () => {
      for (const range of ranges) highlight.delete(range);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key stands in for pins
  }, [ref, content, key]);
}
