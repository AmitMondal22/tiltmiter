import React, { useState, useEffect } from 'react';
import { Plus, Edit, Trash2, X, CheckCircle2, Building2, AlertTriangle } from 'lucide-react';
import { getOrganizations, createOrganization, updateOrganization, deleteOrganization, formatAssetUrl } from '../api/apiClient';
import { useAuth } from '../context/AuthContext';

export default function OrganizationsPage() {
  const { user: currentUser } = useAuth();
  const cardCls = 'rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-xs space-y-3';
  const inputCls = 'w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/15 focus:border-blue-500 transition-colors';

  const [orgsList, setOrgsList] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingOrg, setEditingOrg] = useState(null);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';
  const isOrgAdmin = currentUser?.role === 'ORG_ADMIN';
  const canEditOrg = isSuperAdmin || isOrgAdmin;

  const [formData, setFormData] = useState({
    name: '',
    type: 'PARENT_ORG',
    address: '',
    contactEmail: '',
    description: '',
    logoUrl: '',
    status: 'ACTIVE',
  });
  const [logoPreview, setLogoPreview] = useState('');
  const [logoError, setLogoError] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await getOrganizations();
      if (res?.organizations) {
        setOrgsList(res.organizations);
      }
    } catch (e) {
      setOrgsList([]);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOpenAdd = () => {
    if (!isSuperAdmin) return;
    setEditingOrg(null);
    setLogoPreview('');
    setLogoError('');
    setFormData({
      name: '',
      type: 'PARENT_ORG',
      address: '',
      contactEmail: '',
      description: '',
      logoUrl: '',
      status: 'ACTIVE'
    });
    setModalOpen(true);
  };

  const handleOpenEdit = (org) => {
    if (!canEditOrg) return;
    setEditingOrg(org);
    setLogoPreview(org.logoUrl || '');
    setLogoError('');
    setFormData({
      name: org.name,
      type: org.type || 'PARENT_ORG',
      address: org.address || '',
      contactEmail: org.contactEmail || org.email || '',
      description: org.description || '',
      logoUrl: org.logoUrl || '',
      status: org.status || 'ACTIVE',
    });
    setModalOpen(true);
  };

  const handleLogoFileChange = (e) => {
    setLogoError('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2.5 * 1024 * 1024) {
      setLogoError('Logo file size exceeds 2.5 MB maximum limit.');
      return;
    }

    const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/svg+xml', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      setLogoError('Unsupported format. Please select PNG, JPG, WebP, or SVG.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setLogoPreview(reader.result);
      setFormData(prev => ({ ...prev, logoUrl: reader.result }));
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveLogo = () => {
    setLogoPreview('');
    setFormData(prev => ({ ...prev, logoUrl: '' }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (editingOrg) {
        const res = await updateOrganization(editingOrg.id, formData);
        const updated = res?.organization || { ...editingOrg, ...formData };
        setOrgsList(prev => prev.map(o => o.id === editingOrg.id ? updated : o));
        setMsg({ type: 'success', text: `Organization ${formData.name} updated.` });
      } else {
        const res = await createOrganization(formData);
        if (res?.organization) {
          setOrgsList(prev => [res.organization, ...prev]);
        } else {
          loadData();
        }
        setMsg({ type: 'success', text: `Organization ${formData.name} created.` });
      }
      setModalOpen(false);
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Error saving organization' });
    } finally {
      setTimeout(() => setMsg({ type: '', text: '' }), 3500);
    }
  };

  const handleDelete = async (id) => {
    if (!isSuperAdmin) {
      alert('Only Super Administrators can delete enterprise organizations.');
      return;
    }
    if (window.confirm('Are you sure you want to delete this organization? All connected project data may be affected.')) {
      try {
        await deleteOrganization(id);
        setOrgsList(prev => prev.filter(o => o.id !== id));
        setMsg({ type: 'success', text: `Organization #${id} deleted.` });
      } catch (err) {
        setMsg({ type: 'error', text: err.message || 'Error deleting organization' });
      } finally {
        setTimeout(() => setMsg({ type: '', text: '' }), 3000);
      }
    }
  };

  return (
    <div className="space-y-4 font-sans text-slate-900 animate-fadeIn">
      {/* Toast */}
      {msg.text && (
        <div className={`p-3.5 rounded-xl border flex items-center gap-2 text-xs font-semibold shadow-xs animate-fadeIn ${
          msg.type === 'error' ? 'bg-red-50 border-red-200 text-red-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
        }`}>
          {msg.type === 'error' ? <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" /> : <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Top Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Building2 className="w-5 h-5 text-blue-600" />
            <span>{isOrgAdmin ? 'Organization Profile' : 'Enterprise Organizations'}</span>
          </h2>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            {isOrgAdmin ? 'Manage your registered organization details' : `${orgsList.length} enterprise tenant accounts`}
          </p>
        </div>

        {/* Super Admin Action Button */}
        {isSuperAdmin && (
          <button
            onClick={handleOpenAdd}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Organization</span>
          </button>
        )}
      </div>

      {/* Organizations Table */}
      <div className={cardCls}>
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
          <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
            {isOrgAdmin ? 'Organization Details' : 'Organization Directory'}
          </div>
          <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-100">
            {orgsList.length} total
          </span>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-3.5">Organization Name</th>
                <th className="py-2.5 px-3.5">Address & Contact</th>
                <th className="py-2.5 px-3.5">Projects</th>
                <th className="py-2.5 px-3.5">Status</th>
                {canEditOrg && <th className="py-2.5 px-3.5 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
              {loading && orgsList.length === 0 ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={`skel-${idx}`}>
                    <td colSpan={canEditOrg ? 5 : 4} className="py-3 px-3.5">
                      <div className="h-9 rounded-xl bg-slate-100 animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : orgsList.length === 0 ? (
                <tr>
                  <td colSpan={canEditOrg ? 5 : 4} className="py-8 text-center text-slate-400 text-xs">
                    No organizations found.
                  </td>
                </tr>
              ) : (
                orgsList.map(org => {
                  const projectCount = org.Projects ? org.Projects.length : 0;
                  const statusStr = String(org.status || 'ACTIVE').toUpperCase();

                  return (
                    <tr key={org.id} className="hover:bg-blue-50/40 transition-colors">
                      <td className="py-3.5 px-3.5">
                        <div className="flex items-center gap-3">
                          {org.logoUrl ? (
                            <div className="w-9 h-9 rounded-lg border border-slate-200 bg-white p-1 flex items-center justify-center flex-shrink-0">
                              <img src={formatAssetUrl(org.logoUrl)} alt={org.name} className="max-h-7 max-w-full object-contain" />
                            </div>
                          ) : (
                            <div className="w-9 h-9 rounded-lg border border-blue-200 bg-blue-50 flex items-center justify-center text-blue-700 font-bold text-xs flex-shrink-0">
                              {org.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <div className="font-semibold text-slate-900 text-sm">{org.name}</div>
                            <div className="text-[11px] text-slate-500 font-mono mt-0.5">{org.description || 'Enterprise Tenant'}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3.5">
                        <div className="text-slate-800 font-medium">{org.address || '--'}</div>
                        <div className="text-[11px] text-slate-500 font-mono mt-0.5">{org.contactEmail || '--'}</div>
                      </td>
                      <td className="py-3.5 px-3.5">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-semibold text-[11px]">
                          {projectCount} Projects
                        </span>
                      </td>
                      <td className="py-3.5 px-3.5">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full border font-semibold text-[10px] ${
                          statusStr === 'ACTIVE'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}>
                          {org.status || 'ACTIVE'}
                        </span>
                      </td>
                      {canEditOrg && (
                        <td className="py-3.5 px-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => handleOpenEdit(org)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-300 text-slate-700 hover:text-blue-700 text-[11px] font-semibold transition-colors cursor-pointer"
                              title="Edit organization"
                            >
                              <Edit className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            {isSuperAdmin && (
                              <button
                                onClick={() => handleDelete(org.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-[11px] font-semibold transition-colors cursor-pointer"
                                title="Delete organization"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Delete</span>
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 mb-4">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-blue-600" />
                <span>{editingOrg ? `Edit Organization (${editingOrg.name})` : 'Create Organization'}</span>
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 hover:bg-slate-100 p-1 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3 text-xs text-slate-700">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Organization Name *</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Acme Infra Ltd"
                  className={inputCls}
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Address</label>
                <input
                  type="text"
                  value={formData.address}
                  onChange={e => setFormData({ ...formData, address: e.target.value })}
                  placeholder="Main Office Address"
                  className={inputCls}
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Contact Email</label>
                <input
                  type="email"
                  value={formData.contactEmail}
                  onChange={e => setFormData({ ...formData, contactEmail: e.target.value })}
                  placeholder="contact@company.com"
                  className={inputCls}
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Description / Sector</label>
                <textarea
                  value={formData.description}
                  onChange={e => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Organization description and focus area"
                  rows={2}
                  className={inputCls}
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Custom Brand Logo <span className="text-slate-400 font-normal">(Max 2.5MB)</span>
                </label>
                {logoError && (
                  <div className="mb-2 text-xs font-semibold text-red-600">{logoError}</div>
                )}
                <div className="flex items-center gap-3">
                  {logoPreview ? (
                    <div className="relative w-16 h-12 rounded-xl border border-blue-200 bg-blue-50/30 p-1 flex items-center justify-center">
                      <img src={formatAssetUrl(logoPreview)} alt="Preview" className="max-h-10 max-w-full object-contain" />
                      <button
                        type="button"
                        onClick={handleRemoveLogo}
                        className="absolute -top-1.5 -right-1.5 bg-red-600 text-white rounded-full p-0.5 shadow-sm hover:bg-red-700 cursor-pointer"
                        title="Remove Logo"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ) : null}
                  <input
                    type="file"
                    accept="image/png, image/jpeg, image/jpg, image/svg+xml, image/webp"
                    onChange={handleLogoFileChange}
                    className="text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-blue-200 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer"
                  />
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                >
                  Save Organization
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

