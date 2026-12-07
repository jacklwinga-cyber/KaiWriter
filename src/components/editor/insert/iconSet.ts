import {
  Accessibility, Activity, AlarmClock, Apple, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Award, Baby, Bell, Bike, Book, BookOpen, Brain, Briefcase, Building, Building2, Bus, Calendar, Camera, Car, Cat, ChartBar, ChartLine, ChartPie, Check, CheckCircle, CircleAlert, CircleHelp, Clipboard, ClipboardCheck, Clock, Cloud, CloudRain, Coffee, Cog, Compass, CreditCard, Database, Dog, DollarSign, Droplet, Euro, Eye, FileText, Film, Flag, Flame, Flower, Folder, Gavel, Gift, Globe, GraduationCap, Hammer, Handshake, Headphones, Heart, HeartPulse, Hourglass, House, Image, Info, Key, Landmark, Laptop, Leaf, Lightbulb, Link, List, ListChecks, Lock, Mail, Map, MapPin, Megaphone, MessageCircle, MessageSquare, Mic, Minus, Monitor, Moon, Mountain, Music, Package, Palette, PenTool, Pencil, Phone, Pill, Pizza, Plane, Plus, PoundSterling, Printer, Puzzle, Recycle, RefreshCw, Repeat, Rocket, Scale, School, Search, Send, Server, Settings, Shield, ShieldCheck, Ship, ShoppingBag, ShoppingCart, Smartphone, Smile, Snowflake, Star, Stethoscope, Sun, Tablet, Target, ThumbsUp, Train, TreePine, TrendingDown, TrendingUp, TriangleAlert, Trophy, Truck, Unlock, User, UserRound, Users, Utensils, Wallet, Wifi, Wrench, X, XCircle, Zap,
  type LucideIcon,
} from 'lucide-react';

/** The icons offered by Insert ▸ Icons (Lucide, bundled with the app), grouped as in Word. */

export const ICON_GROUPS: Array<{ name: string; icons: string[] }> = [
  { name: 'People', icons: ['User', 'Users', 'UserRound', 'Baby', 'Accessibility', 'Handshake', 'Smile', 'ThumbsUp', 'Heart'] },
  { name: 'Business', icons: ['Briefcase', 'Building', 'Building2', 'Landmark', 'Target', 'Trophy', 'Award', 'Rocket', 'Flag', 'Lightbulb', 'Puzzle', 'Brain', 'Megaphone', 'Scale', 'Gavel'] },
  { name: 'Analytics', icons: ['ChartBar', 'ChartPie', 'ChartLine', 'TrendingUp', 'TrendingDown', 'Activity'] },
  { name: 'Money and shopping', icons: ['PoundSterling', 'DollarSign', 'Euro', 'CreditCard', 'Wallet', 'ShoppingCart', 'ShoppingBag', 'Package', 'Truck', 'Gift'] },
  { name: 'Communication', icons: ['Mail', 'Phone', 'MessageSquare', 'MessageCircle', 'Send', 'Bell', 'Mic', 'Headphones'] },
  { name: 'Time and places', icons: ['Calendar', 'Clock', 'AlarmClock', 'Hourglass', 'Globe', 'Map', 'MapPin', 'Compass', 'House', 'School', 'Mountain'] },
  { name: 'Travel', icons: ['Car', 'Plane', 'Train', 'Bus', 'Ship', 'Bike'] },
  { name: 'Education and arts', icons: ['GraduationCap', 'BookOpen', 'Book', 'Pencil', 'PenTool', 'Palette', 'Camera', 'Image', 'Music', 'Film'] },
  { name: 'Technology', icons: ['Laptop', 'Monitor', 'Smartphone', 'Tablet', 'Printer', 'Server', 'Database', 'Cloud', 'Wifi', 'Zap'] },
  { name: 'Security and tools', icons: ['Lock', 'Unlock', 'Key', 'Shield', 'ShieldCheck', 'Settings', 'Wrench', 'Hammer', 'Cog'] },
  { name: 'Nature and weather', icons: ['Leaf', 'TreePine', 'Flower', 'Sun', 'Moon', 'CloudRain', 'Snowflake', 'Flame', 'Droplet', 'Recycle', 'Dog', 'Cat'] },
  { name: 'Food and health', icons: ['Coffee', 'Utensils', 'Apple', 'Pizza', 'Stethoscope', 'HeartPulse', 'Pill'] },
  { name: 'Signs and symbols', icons: ['Check', 'CheckCircle', 'X', 'XCircle', 'CircleAlert', 'TriangleAlert', 'Info', 'CircleHelp', 'Plus', 'Minus', 'Star', 'Search', 'Eye', 'Link'] },
  { name: 'Arrows', icons: ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'RefreshCw', 'Repeat'] },
  { name: 'Documents', icons: ['FileText', 'Folder', 'Clipboard', 'ClipboardCheck', 'List', 'ListChecks'] },
];

export const ICONS: Record<string, LucideIcon> = {
  Accessibility, Activity, AlarmClock, Apple, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Award, Baby, Bell, Bike, Book, BookOpen, Brain, Briefcase, Building, Building2, Bus, Calendar, Camera, Car, Cat, ChartBar, ChartLine, ChartPie, Check, CheckCircle, CircleAlert, CircleHelp, Clipboard, ClipboardCheck, Clock, Cloud, CloudRain, Coffee, Cog, Compass, CreditCard, Database, Dog, DollarSign, Droplet, Euro, Eye, FileText, Film, Flag, Flame, Flower, Folder, Gavel, Gift, Globe, GraduationCap, Hammer, Handshake, Headphones, Heart, HeartPulse, Hourglass, House, Image, Info, Key, Landmark, Laptop, Leaf, Lightbulb, Link, List, ListChecks, Lock, Mail, Map, MapPin, Megaphone, MessageCircle, MessageSquare, Mic, Minus, Monitor, Moon, Mountain, Music, Package, Palette, PenTool, Pencil, Phone, Pill, Pizza, Plane, Plus, PoundSterling, Printer, Puzzle, Recycle, RefreshCw, Repeat, Rocket, Scale, School, Search, Send, Server, Settings, Shield, ShieldCheck, Ship, ShoppingBag, ShoppingCart, Smartphone, Smile, Snowflake, Star, Stethoscope, Sun, Tablet, Target, ThumbsUp, Train, TreePine, TrendingDown, TrendingUp, TriangleAlert, Trophy, Truck, Unlock, User, UserRound, Users, Utensils, Wallet, Wifi, Wrench, X, XCircle, Zap,
};

/** "ShieldCheck" → "Shield check". */
export function iconLabel(name: string): string {
  const words = name.replace(/([a-z])([A-Z0-9])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A rendered icon's SVG as a picture: sized for print and drawn in `color`. */
export function iconSvgDataUrl(svgMarkup: string, color: string): string {
  const safe = /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#000000';
  const svg = svgMarkup
    .replace(/\s(class|aria-hidden)="[^"]*"/g, '')
    .replace(/currentColor/g, safe)
    .replace(/\swidth="[^"]*"/, ' width="192"')
    .replace(/\sheight="[^"]*"/, ' height="192"')
    .replace(/^<svg(?![^>]*xmlns=)/, '<svg xmlns="http://www.w3.org/2000/svg"');
  const bytes = new TextEncoder().encode(svg);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}
