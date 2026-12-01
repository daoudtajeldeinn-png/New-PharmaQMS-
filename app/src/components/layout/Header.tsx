import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  User,
  LogOut,
  Settings,
  Menu,
  X,
} from 'lucide-react';
import { GlobalSearch } from './GlobalSearch';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useSecurity } from '@/components/security/SecurityProvider';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';

interface HeaderNotification {
  id: string | number;
  title: string;
  message: string;
  type: string;
  is_read?: boolean;
  created_at?: string;
  time?: string | Date;
}

interface HeaderProps {
  onMenuToggle?: () => void;
  isMenuOpen?: boolean;
}

export function Header({ onMenuToggle, isMenuOpen }: HeaderProps) {
  const { user, logout } = useSecurity();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<HeaderNotification[]>([]);

  useEffect(() => {
    if (!user) return;

    // Fetch initial notifications
    const fetchNotifications = async () => {
      try {
        const { data, error } = await supabase
          .from('notifications')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(20);
        
        if (error) throw error;
        setNotifications(data || []);
      } catch (err) {
        console.error('Error fetching notifications:', err);
      }
    };

    fetchNotifications();

    // Subscribe to new notifications
    const subscription = supabase
      .channel('notifications-channel')
      .on('postgres_changes', { 
        event: '*', 
        schema: 'public', 
        table: 'notifications',
        filter: `user_id=eq.${user.id}`
      }, (payload) => {
        if (payload.eventType === 'INSERT') {
          setNotifications(prev => [payload.new, ...prev]);
          toast.info(`New Alert: ${payload.new.title}`);
        } else if (payload.eventType === 'UPDATE') {
          setNotifications(prev => prev.map(n => n.id === payload.new.id ? payload.new : n));
        } else if (payload.eventType === 'DELETE') {
          setNotifications(prev => prev.filter(n => n.id !== payload.old.id));
        }
      })
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, [user]);

  const handleMarkRead = async (id: string | number) => {
    try {
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n));
      await supabase.from('notifications').update({ is_read: true }).eq('id', id);
      toast.success('Notification acknowledged');
    } catch (err) {
      console.error('Error updating notification', err);
    }
  };

  const clearAllNotifications = async () => {
    try {
      if (!user) return;
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
      await supabase.from('notifications').update({ is_read: true }).eq('user_id', user.id);
      toast.success('All notifications cleared');
    } catch (err) {
      console.error('Error clearing notifications', err);
    }
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleLogout = () => {
    const confirmed = window.confirm('Are you sure you want to terminate your current session?');

    if (confirmed) {
      logout();
      toast.success('Session terminated successfully');
    }
  };

  return (
    <header className="fixed top-0 z-30 flex h-20 items-center justify-between border-b border-white/10 bg-white/60 backdrop-blur-2xl dark:bg-slate-900/60 px-4 sm:px-8 left-0 lg:left-72 right-0 glass-panel transition-[left] duration-300">
      <div className="flex items-center gap-4 sm:gap-6">
        <Button
          variant="ghost"
          size="icon"
          onClick={onMenuToggle}
          className="lg:hidden"
          aria-label="Toggle navigation menu"
        >
          {isMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </Button>
        <GlobalSearch />
      </div>

      <div className="flex items-center gap-4">
        {/* Quick Help Status */}
        <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 bg-emerald-500/10 border border-emerald-500/20 rounded-full">
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-[10px] font-black text-emerald-600 uppercase tracking-widest">System Secure</span>
        </div>

        {/* Notifications */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="relative group">
              <div className="absolute -inset-1 bg-indigo-500 rounded-full blur opacity-0 group-hover:opacity-20 transition" />
              <Bell className="h-5 w-5 relative" />
              {unreadCount > 0 && (
                <Badge
                  variant="destructive"
                  className="absolute -right-1 -top-1 h-5 w-5 flex items-center justify-center rounded-full p-0 text-[10px] font-black border-2 border-white shadow-lg"
                >
                  {unreadCount}
                </Badge>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-96 glass-card border-none p-0 overflow-hidden mt-2">
            <div className="bg-slate-900 p-4 border-b border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-white uppercase tracking-widest">Active Alerts</span>
                <div className="flex gap-2 items-center">
                  <Badge variant="secondary" className="bg-white/10 text-white border-none">{unreadCount} Issues</Badge>
                  {unreadCount > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => { e.stopPropagation(); clearAllNotifications(); }}
                      className="h-6 text-[9px] text-slate-400 hover:text-white uppercase font-black"
                    >
                      Clear All
                    </Button>
                  )}
                </div>
              </div>
            </div>
            <div className="max-h-[400px] overflow-y-auto custom-scrollbar">
              {notifications.map((notification) => (
                <DropdownMenuItem
                  key={notification.id}
                  onDoubleClick={() => handleMarkRead(notification.id)}
                  className={cn(
                    'flex flex-col items-start gap-1 p-4 border-b border-white/5 cursor-pointer hover:bg-white/5 transition-all',
                    !notification.is_read && 'bg-indigo-500/5'
                  )}
                >
                  <div className="flex w-full items-center justify-between mb-1">
                    <span className="text-sm font-bold">{notification.title}</span>
                    <Badge
                      variant={
                        notification.type === 'error'
                          ? 'destructive'
                          : notification.type === 'warning'
                            ? 'default'
                            : 'secondary'
                      }
                      className="text-[9px] font-black uppercase"
                    >
                      {notification.type}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed">{notification.message}</p>
                  <span className="text-[9px] font-bold text-slate-400 uppercase mt-1">
                    {notification.created_at ? new Date(notification.created_at).toLocaleString() : (typeof notification.time === 'object' ? notification.time.toLocaleString() : (notification.time || 'Just now'))}
                  </span>
                </DropdownMenuItem>
              ))}
            </div>
            <div className="p-3 text-center border-t border-white/5">
              <Button
                variant="ghost"
                onClick={() => navigate('/reports')}
                className="w-full text-[10px] font-black text-indigo-500 uppercase tracking-widest h-8"
              >
                View Full Intelligence Feed
              </Button>
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* User Profile */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="gap-3 p-1 pr-4 rounded-2xl hover:bg-white/50 transition-all border border-transparent hover:border-white/20">
              <div className="relative">
                <div className="absolute -inset-0.5 bg-gradient-to-br from-indigo-500 to-blue-600 rounded-full blur-sm opacity-20" />
                <div className="relative flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-blue-600 text-white font-black shadow-inner">
                  {user?.name?.charAt(0) || 'U'}
                </div>
              </div>
              <div className="hidden text-right md:block">
                <p className="text-xs font-black uppercase tracking-tight leading-none mb-1">{user?.name || 'Administrator'}</p>
                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">{user?.department || 'Quality Control'}</p>
              </div>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 glass-card border-none mt-2">
            <DropdownMenuLabel className="text-xs font-black uppercase tracking-widest p-4">Operation Center</DropdownMenuLabel>
            <DropdownMenuSeparator className="bg-white/10" />
            <DropdownMenuItem
              className="p-3 gap-3 cursor-pointer"
              onClick={() => navigate('/settings')}
            >
              <User className="h-4 w-4 text-indigo-500" />
              <span className="text-xs font-bold">Profile Overview</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              className="p-3 gap-3 cursor-pointer"
              onClick={() => navigate('/settings')}
            >
              <Settings className="h-4 w-4 text-indigo-500" />
              <span className="text-xs font-bold">System Settings</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator className="bg-white/10" />
            <DropdownMenuItem
              className="p-3 gap-3 text-rose-500 focus:text-rose-500 cursor-pointer"
              onClick={handleLogout}
            >
              <LogOut className="h-4 w-4" />
              <span className="text-xs font-black uppercase tracking-widest">Terminate Session</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
