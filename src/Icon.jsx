import arrow_forward from "./icons/arrow_forward.svg";
import calendar from "./icons/calendar.svg";
import check from "./icons/check.svg";
import drag from "./icons/drag.svg";
import menu from "./icons/menu.svg";
import plus from "./icons/plus.svg";
import star from "./icons/star.svg";
import x from "./icons/x.svg";

const ICONS = { arrow_forward, calendar, check, drag, menu, plus, star, x };

// The files are plain black. Each one is used as a mask filled with the current text color,
// so color and size come from classes where the icon is used (every arrow is arrow_forward, rotated).
export default function Icon({ name, className = "" }) {
  const mask = `url("${ICONS[name]}") center / contain no-repeat`;
  return (
    <span
      aria-hidden
      className={`inline-block flex-shrink-0 bg-current ${className}`}
      style={{ mask, WebkitMask: mask }}
    />
  );
}
