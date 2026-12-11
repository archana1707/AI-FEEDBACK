import { useEffect, useState } from 'react';
import { User, Server, Database, Sparkles, Activity } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { fetchHealthStatus } from '../api/insightsApi';
import LoadingSpinner from '../components/common/LoadingSpinner';

export default function SettingsPage() {
  const { user } = useAuth();
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadHealth = async () => {
      try {
        const data = await fetchHealthStatus();
        setHealth(data);
      } catch {
        setHealth(null);
      } finally {
        setLoading(false);
      }
    };
    loadHealth();
  }, []);

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Settings</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Account profile and backend service connectivity status
        </p>
      </div>

      {/* User Account Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6">
        <div className="flex items-center gap-2 text-indigo-600 font-semibold text-sm mb-4">
          <User className="w-4 h-4" />
          Account Profile
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
            <p className="text-xs text-slate-500">Full Name</p>
            <p className="text-sm font-semibold text-slate-900 mt-1">{user?.name || 'N/A'}</p>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
            <p className="text-xs text-slate-500">Email Address</p>
            <p className="text-sm font-semibold text-slate-900 mt-1">{user?.email || 'N/A'}</p>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
            <p className="text-xs text-slate-500">Member Since</p>
            <p className="text-sm font-semibold text-slate-900 mt-1">
              {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'N/A'}
            </p>
          </div>
        </div>
      </div>

      {/* System Status */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6">
        <div className="flex items-center gap-2 text-indigo-600 font-semibold text-sm mb-4">
          <Activity className="w-4 h-4" />
          Service Health &amp; Integrations
        </div>

        {loading ? (
          <LoadingSpinner label="Checking service health..." />
        ) : !health ? (
          <p className="text-sm text-rose-600">Unable to reach backend health endpoint.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 flex items-center gap-3">
              <Database className="w-5 h-5 text-indigo-600 shrink-0" />
              <div>
                <p className="text-xs text-slate-500">MongoDB</p>
                <p className="text-sm font-semibold text-slate-900 capitalize">
                  {health.services?.database || 'unknown'}
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 flex items-center gap-3">
              <Server className="w-5 h-5 text-violet-600 shrink-0" />
              <div>
                <p className="text-xs text-slate-500">Redis Cache (5m TTL)</p>
                <p className="text-sm font-semibold text-slate-900 capitalize">
                  {health.services?.redis || 'unavailable'}
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 flex items-center gap-3">
              <Sparkles className="w-5 h-5 text-emerald-600 shrink-0" />
              <div>
                <p className="text-xs text-slate-500">
                  AI Provider ({health.services?.ai?.provider || 'gemini'})
                </p>
                <p className="text-sm font-semibold text-slate-900">
                  {health.services?.ai?.configured ? 'Configured' : 'Not Configured'}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

