import type { ReactNode, SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number | string };

function makeIcon(name: string, children: ReactNode) {
  function Icon({ size = 24, ...props }: IconProps) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        {...props}
      >
        {children}
      </svg>
    );
  }
  Icon.displayName = name;
  return Icon;
}

const alert = <><circle cx="12" cy="12" r="9" /><path d="M12 7v6" /><path d="M12 17h.01" /></>;
export const AlertCircle = makeIcon("AlertCircle", alert);
export const CircleAlert = makeIcon("CircleAlert", alert);
export const ArrowLeft = makeIcon("ArrowLeft", <><path d="m15 18-6-6 6-6" /><path d="M9 12h11" /></>);
export const ArrowRight = makeIcon("ArrowRight", <><path d="m9 18 6-6-6-6" /><path d="M4 12h11" /></>);
export const ArrowUpRight = makeIcon("ArrowUpRight", <><path d="M7 17 17 7" /><path d="M7 7h10v10" /></>);
export const Check = makeIcon("Check", <path d="m5 12 4 4L19 6" />);
export const ChevronDown = makeIcon("ChevronDown", <path d="m6 9 6 6 6-6" />);
export const ChevronRight = makeIcon("ChevronRight", <path d="m9 18 6-6-6-6" />);
export const ChevronUp = makeIcon("ChevronUp", <path d="m18 15-6-6-6 6" />);
export const Circle = makeIcon("Circle", <circle cx="12" cy="12" r="9" />);
export const Clock3 = makeIcon("Clock3", <><circle cx="12" cy="12" r="9" /><path d="M12 7v5h4" /></>);
export const Download = makeIcon("Download", <><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" /></>);
export const ExternalLink = makeIcon("ExternalLink", <><path d="M14 5h5v5" /><path d="m10 14 9-9" /><path d="M19 14v5H5V5h5" /></>);
export const FileImage = makeIcon("FileImage", <><path d="M6 2h8l4 4v16H6z" /><path d="M14 2v5h5" /><circle cx="10" cy="12" r="1.5" /><path d="m8 19 3-3 2 2 2-2 3 3" /></>);
export const Film = makeIcon("Film", <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M7 5v14M17 5v14M3 9h4M17 9h4M3 15h4M17 15h4" /></>);
export const FolderOpen = makeIcon("FolderOpen", <><path d="M3 7h7l2 2h9l-2 10H5z" /><path d="M3 7v12" /></>);
export const Image = makeIcon("Image", <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="m4 18 5-5 4 4 2-2 5 5" /></>);
export const Layers3 = makeIcon("Layers3", <><path d="m12 3 9 5-9 5-9-5z" /><path d="m3 12 9 5 9-5" /><path d="m3 16 9 5 9-5" /></>);
export const Lightbulb = makeIcon("Lightbulb", <><path d="M9 18h6M10 22h4" /><path d="M8 14a7 7 0 1 1 8 0c-1 1-1 2-1 4H9c0-2 0-3-1-4Z" /></>);
export const LoaderCircle = makeIcon("LoaderCircle", <><path d="M21 12a9 9 0 1 1-6.2-8.6" /><path d="M21 3v6h-6" /></>);
export const LockKeyhole = makeIcon("LockKeyhole", <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /><circle cx="12" cy="15" r="1" /><path d="M12 16v2" /></>);
export const MessageSquareText = makeIcon("MessageSquareText", <><path d="M4 4h16v13H8l-4 4z" /><path d="M8 9h8M8 13h5" /></>);
export const Mic2 = makeIcon("Mic2", <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8" /></>);
export const Minimize2 = makeIcon("Minimize2", <><path d="m4 14 6 6M10 14v6H4" /><path d="m20 10-6-6M14 10V4h6" /></>);
export const Paperclip = makeIcon("Paperclip", <path d="m20 11-8 8a5 5 0 0 1-7-7l9-9a3.5 3.5 0 0 1 5 5l-9 9a2 2 0 0 1-3-3l8-8" />);
export const PencilLine = makeIcon("PencilLine", <><path d="m14 6 4 4M3 21l3-1 12-12a2.8 2.8 0 0 0-4-4L2 16l1 5Z" /><path d="M10 21h11" /></>);
export const Play = makeIcon("Play", <path d="m8 5 11 7-11 7z" />);
export const Plus = makeIcon("Plus", <><path d="M12 5v14M5 12h14" /></>);
export const RotateCcw = makeIcon("RotateCcw", <><path d="M4 8V3m0 0h5M4 3l4 4" /><path d="M5 13a8 8 0 1 0 3-6" /></>);
export const Send = makeIcon("Send", <><path d="m22 2-7 20-4-9-9-4z" /><path d="M22 2 11 13" /></>);
export const Settings2 = makeIcon("Settings2", <><path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h7M15 18h5" /><circle cx="16" cy="6" r="2" /><circle cx="8" cy="12" r="2" /><circle cx="13" cy="18" r="2" /></>);
export const ShieldCheck = makeIcon("ShieldCheck", <><path d="M12 3 20 6v6c0 5-3 8-8 10-5-2-8-5-8-10V6z" /><path d="m8 12 3 3 5-6" /></>);
export const Sparkles = makeIcon("Sparkles", <><path d="m12 3 1.5 5.5L19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5z" /><path d="M19 3v4M21 5h-4M5 17v3M6.5 18.5h-3" /></>);
export const TerminalSquare = makeIcon("TerminalSquare", <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="m7 9 3 3-3 3M13 15h4" /></>);
export const X = makeIcon("X", <><path d="M6 6l12 12M18 6 6 18" /></>);
