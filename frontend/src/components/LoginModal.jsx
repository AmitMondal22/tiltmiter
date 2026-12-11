import React, { useState } from 'react';
import { X, Lock, User, CheckCircle2, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import appLogo from '../assets/logo/logo.png';
import { formatAssetUrl, getPublicTenantLogo } from '../api/apiClient';

export default function LoginModal({ isOpen, onClose, forceOpen }) {
  const { user, login } = useAuth();
  const [username, setUsername] = useState('superadmin');
  const [password, setPassword] = useState('superadmin123');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [displayLogo, setDisplayLogo] = useState(() => {
    try {
      const cached = localStorage.getItem('tiltmeter_org_logo');
      if (cached) return cached;
    } catch (e) {}
    return appLogo;
  });

  React.useEffect(() => {
    if (!isOpen) return;

    if (user?.role === 'SUPER_ADMIN') {
      setDisplayLogo(appLogo);
      return;
    }

    const orgLogo = user?.Organization?.logoUrl || user?.organizationLogo;
    if (orgLogo) {
      setDisplayLogo(orgLogo);
    } else {
      getPublicTenantLogo()
        .then((res) => {
          if (res?.logoUrl) {
            setDisplayLogo(res.logoUrl);
          } else {
            setDisplayLogo(appLogo);
          }
        })
        .catch(() => {
          const cached = localStorage.getItem('tiltmeter_org_logo');
          setDisplayLogo(cached || appLogo);
        });
    }
  }, [user, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      const res = await login(username, password);
      if (res?.user?.role === 'SUPER_ADMIN') {
        setDisplayLogo(appLogo);
      } else {
        const orgLogo = res?.user?.Organization?.logoUrl || res?.user?.organizationLogo;
        setDisplayLogo(orgLogo || appLogo);
      }
      setSuccess(`Welcome back, ${res.user.fullName}!`);
      setTimeout(() => {
        setSuccess('');
        if (onClose) onClose();
      }, 800);
    } catch (err) {
      setError(err.message || 'Invalid login credentials');
    } finally {
      setLoading(false);
    }
  };

  const quickSelectRole = (u, p) => {
    setUsername(u);
    setPassword(p);
    if (u === 'superadmin' || u.toLowerCase().includes('admin')) {
      setDisplayLogo(appLogo);
      try {
        localStorage.removeItem('tiltmeter_org_logo');
        localStorage.removeItem('tiltmeter_org_name');
      } catch (e) {}
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4 font-sans">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl p-6 sm:p-7 text-slate-900 transition-all">
        {/* Logo & Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="h-10 flex items-center justify-center">
              <img
                src={formatAssetUrl(displayLogo) || appLogo}
                alt="Organization Logo"
                onError={(e) => {
                  if (e.currentTarget.src !== appLogo) {
                    e.currentTarget.src = appLogo;
                  }
                }}
                className="max-h-10 max-w-full object-contain transition-all"
              />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Sign In</h2>
              <p className="text-xs text-slate-500 font-medium">Inclinometer Monitoring Platform</p>
            </div>
          </div>

          {!forceOpen && onClose && (
            <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {error && (
          <div className="mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold animate-fadeIn">
            {error}
          </div>
        )}

        {success && (
          <div className="mt-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2 animate-fadeIn">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{success}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4 mt-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Username / Operator ID
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="superadmin"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 font-medium text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 font-medium text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <span>Sign In to Platform</span>
            )}
          </button>
        </form>

        {/* Default Administrator Access */}
        <div className="mt-5 pt-4 border-t border-slate-100">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
            Default Administrator Access
          </div>
          <div className="flex justify-center text-[11px]">
            <button
              type="button"
              onClick={() => quickSelectRole('superadmin', 'superadmin123')}
              className="w-full p-2.5 rounded-xl border border-blue-200 bg-blue-50/60 hover:bg-blue-50 text-left font-semibold cursor-pointer transition-colors"
            >
              <div className="text-blue-900 text-[11px]">Super Administrator</div>
              <div className="text-[10px] text-blue-600 font-mono">superadmin / superadmin123</div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}


