import React from 'react';
import {
  Zap,
  Battery,
  Shield,
  ShieldCheck,
  Flame,
  Gauge,
  Cpu,
  Layers,
  Wrench,
  Check,
  X,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ShoppingBag,
  ShoppingCart,
  Star,
  Sparkles,
  Phone,
  Mail,
  MapPin,
  Clock,
  ArrowRight,
  Filter,
  Search,
  Volume2,
  VolumeX,
  RotateCcw,
  Sliders,
  Bike,
  Droplet,
  MessageCircle,
  Truck,
  Pause,
  Play,
  Menu,
} from 'lucide-react';

export const ICONS = {
  zap: Zap,
  battery: Battery,
  shield: Shield,
  shieldCheck: ShieldCheck,
  flame: Flame,
  gauge: Gauge,
  cpu: Cpu,
  layers: Layers,
  wrench: Wrench,
  check: Check,
  x: X,
  chevronRight: ChevronRight,
  chevronDown: ChevronDown,
  chevronUp: ChevronUp,
  chevronLeft: ChevronLeft,
  shoppingBag: ShoppingBag,
  star: Star,
  sparkles: Sparkles,
  phone: Phone,
  mail: Mail,
  mapPin: MapPin,
  clock: Clock,
  arrowRight: ArrowRight,
  filter: Filter,
  search: Search,
  volume2: Volume2,
  volumeX: VolumeX,
  rotateCcw: RotateCcw,
  sliders: Sliders,
  bike: Bike,
  shoppingCart: ShoppingCart,
  shopping: ShoppingBag,
  droplet: Droplet,
  messageCircle: MessageCircle,
  whatsapp: Phone,
  truck: Truck,
  pause: Pause,
  play: Play,
  menu: Menu,
};

export type IconName = keyof typeof ICONS;

export interface IconProps {
  name: IconName;
  size?: number | string;
  className?: string;
}

export const Icon: React.FC<IconProps> = ({ name, size = 18, className = '' }) => {
  const Component = ICONS[name] || Zap;
  return <Component size={size} className={className} />;
};
