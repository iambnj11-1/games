import { useState } from 'react'
// One place that maps icon names (used in the data files) to Lucide icons.
// Importing them by name keeps the final bundle small.
import {
  Archive, ArrowBigUp, Armchair, BadgeAlert, Banknote, BatteryLow, Binoculars, Bomb, BookOpen, Car, Check,
  ChevronRight, CircleHelp, Cloud, Coins, Cross, Crosshair, Crown, Dices, DollarSign, DoorClosed, Droplet,
  Droplets, Eye, FileLock, Flame, Footprints, Frown, Gem, Hammer, Hand, Heart, HeartPulse, House, IdCard,
  Info, Layers, Lock, MapPin, Mountain, Music, Package, PenTool, Phone, Play, Radio, RotateCcw, Scissors,
  Shield, ShieldAlert, ShieldCheck, ShieldPlus, Siren, Skull, Slice, Smartphone, Sparkles, Stethoscope,
  Store, Swords, Target, Trash2, Trophy, User, UserRound, Users, Volume2, VolumeX, Wallet, Wrench, X, Zap,
  Bed, Hourglass,
  Maximize, Minimize, Anchor,
  Weight, Bandage, Receipt, ScrollText, Ear, Eraser, MessageSquareWarning,
} from 'lucide-react'

const ICONS = {
  Archive, ArrowBigUp, Armchair, BadgeAlert, Banknote, BatteryLow, Binoculars, Bomb, BookOpen, Car, Check,
  ChevronRight, CircleHelp, HelpCircle: CircleHelp, Cloud, Coins, Cross, Crosshair, Crown, Dices, DollarSign,
  DoorClosed, Droplet, Droplets, Eye, FileLock, Flame, Footprints, Frown, Gem, Hammer, Hand, Heart, HeartPulse,
  House, IdCard, Info, Layers, Lock, MapPin, Mountain, Music, Package, PenTool, Phone, Play, Radio, RotateCcw,
  Scissors, Shield, ShieldAlert, ShieldCheck, ShieldPlus, Siren, Skull, Slice, Smartphone, Sparkles,
  Stethoscope, Store, Swords, Target, Trash2, Trophy, User, UserRound, Users, Volume2, VolumeX, Wallet,
  Wrench, X, Zap, Bed, Hourglass, Maximize, Minimize, Anchor,
  Weight, Bandage, Receipt, ScrollText, Ear, Eraser, MessageSquareWarning,
}

export default function Icon({ name, className = 'size-5', strokeWidth = 2, label }) {
  const C = ICONS[name] || CircleHelp
  return <C className={className} strokeWidth={strokeWidth} aria-hidden={label ? undefined : true} aria-label={label} role={label ? 'img' : undefined} />
}

/** Shows a picture if `art` is set and loads, otherwise falls back to the icon. */
export function ArtOrIcon({ art, icon, className = 'size-5', imgClassName = '' }) {
  const [broken, setBroken] = useState(false)
  if (art && !broken) {
    return <img src={art} alt="" className={`h-full w-full object-cover ${imgClassName}`} onError={() => setBroken(true)} draggable={false} />
  }
  return <Icon name={icon} className={className} />
}
