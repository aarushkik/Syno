import { expect, it } from "vitest";
import { normalizeMath } from "@/lib/app/math";

it.each([
  ["\\(x^2\\) is a square", "$$x^2$$ is a square"],
  ["\\[E = mc^2\\]", "\n$$\nE = mc^2\n$$\n"],
  ["so $a_1 + b$ works", "so $$a_1 + b$$ works"],
  ["It costs $5 and then $10.", "It costs $5 and then $10."],
  ["from $5 = cheap to $10", "from $5 = cheap to $10"],
  ["`$x^2$` stays", "`$x^2$` stays"],
  ["```sh\necho \\(a\\) $x_1$\n```", "```sh\necho \\(a\\) $x_1$\n```"],
  ["$$\nx^2\n$$", "$$\nx^2\n$$"],
])("%j", (from, to) => expect(normalizeMath(from)).toBe(to));
