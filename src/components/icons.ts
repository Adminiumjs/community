/** The icons the app draws, by their lucide names, so only these are in a bundle. Both sides use this map. */
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, AtSign, Ban, Bell, BookOpen, CalendarDays, CalendarPlus, Check, ChevronDown, ChevronRight, CircleAlert, CircleCheck, CirclePause, CircleHelp, Clock, Copy, CreditCard, DoorOpen, Download, Ellipsis, ExternalLink, Eye, EyeOff, FileText, FileUp, FileVideo,
  Film, Flag, Globe, Heart, House, Image, Inbox, Info, Layers, LayoutGrid, Library, Link, LoaderCircle, Lock, LogOut, Mail, MapPin, Megaphone, Menu, MessageSquare, MessagesSquare, Mic, Pencil, Pin, Play, Plus, RefreshCw, Reply, Rocket, Scale, Search, Send,
  Settings, ShieldCheck, Trash2, TriangleAlert, Undo2, Upload, UserPlus, UserRound, Users, Video, WifiOff, X,
  type LucideIcon,
} from "lucide-react";

export const ICONS = {
  "arrow-down": ArrowDown, "arrow-left": ArrowLeft, "arrow-right": ArrowRight, "arrow-up": ArrowUp, "at-sign": AtSign, ban: Ban, bell: Bell, "book-open": BookOpen, "calendar-days": CalendarDays, "calendar-plus": CalendarPlus, check: Check, "chevron-down": ChevronDown, "chevron-right": ChevronRight, "circle-alert": CircleAlert, "circle-check": CircleCheck,
  "circle-pause": CirclePause, "circle-help": CircleHelp, clock: Clock, copy: Copy, "credit-card": CreditCard, "door-open": DoorOpen, download: Download, ellipsis: Ellipsis, "external-link": ExternalLink, eye: Eye, "eye-off": EyeOff, "file-text": FileText, "file-up": FileUp, "file-video": FileVideo, film: Film, flag: Flag, globe: Globe, heart: Heart, house: House,
  image: Image, inbox: Inbox, info: Info, layers: Layers, "layout-grid": LayoutGrid, library: Library, link: Link, "loader-circle": LoaderCircle, lock: Lock, "log-out": LogOut, mail: Mail, "map-pin": MapPin, megaphone: Megaphone, menu: Menu, "message-square": MessageSquare, "messages-square": MessagesSquare, mic: Mic, pencil: Pencil,
  pin: Pin, play: Play, plus: Plus, "refresh-cw": RefreshCw, reply: Reply, rocket: Rocket, scale: Scale, search: Search, send: Send, settings: Settings, "shield-check": ShieldCheck, "trash-2": Trash2, "triangle-alert": TriangleAlert, "undo-2": Undo2, upload: Upload, "user-plus": UserPlus, "user-round": UserRound, users: Users, video: Video,
  "wifi-off": WifiOff, x: X,
} satisfies Record<string, LucideIcon>;
export type IconName = keyof typeof ICONS;

/** Icons that point a way turn round when the page reads right to left. */
export const FLIPPED: ReadonlySet<IconName> = new Set(["arrow-left", "arrow-right", "chevron-right", "log-out", "send", "undo-2", "external-link", "reply"]);
