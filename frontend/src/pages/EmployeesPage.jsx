import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, KeyRound, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import {
  getEmployees,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  resetEmployeePassword,
} from '../services/api.js';
import './EmployeesPage.css';

const ROLE_OPTIONS = ['MANAGER', 'CASHIER', 'INVENTORY_MANAGER'];

const EMPTY_FORM = {
  name: '',
  email: '',
  phone: '',
  role: 'CASHIER',
  password: '',
};

export default function EmployeesPage({ token }) {
  const { t } = useTranslation();
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const result = await getEmployees(token);
      setEmployees(result.employees || []);
    } catch (err) {
      setError(err.message || t('employees.errLoad'));
    } finally {
      setLoading(false);
    }
  }, [token, t]);

  useEffect(() => {
    if (token) loadEmployees();
  }, [token, loadEmployees]);

  function showNotice(message) {
    setNotice(message);
    window.setTimeout(() => setNotice(''), 4000);
  }

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError('');

    try {
      await createEmployee(token, {
        name: form.name,
        email: form.email || undefined,
        phone: form.phone || undefined,
        role: form.role,
        password: form.password,
      });

      setForm(EMPTY_FORM);
      setFormOpen(false);
      showNotice(t('employees.created'));
      await loadEmployees();
    } catch (err) {
      setFormError(err.message || t('employees.errCreate'));
    }
  }

  async function handleRoleChange(employeeId, role) {
    setError('');

    try {
      await updateEmployee(token, employeeId, { role });
      showNotice(t('employees.updated'));
      await loadEmployees();
    } catch (err) {
      setError(err.message || t('employees.errUpdate'));
      await loadEmployees();
    }
  }

  async function handleToggleActive(employee) {
    setError('');

    try {
      await updateEmployee(token, employee.id, {
        isActive: !employee.isActive,
      });
      showNotice(t('employees.updated'));
      await loadEmployees();
    } catch (err) {
      setError(err.message || t('employees.errUpdate'));
      await loadEmployees();
    }
  }

  async function handleResetPassword(employee) {
    const password = window.prompt(
      t('employees.newPasswordPrompt', { name: employee.name })
    );

    if (!password) return;

    try {
      await resetEmployeePassword(token, employee.id, password);
      showNotice(t('employees.passwordReset'));
    } catch (err) {
      setError(err.message || t('employees.errUpdate'));
    }
  }

  async function handleDelete(employee) {
    const confirmed = window.confirm(
      t('employees.deleteConfirm', { name: employee.name })
    );

    if (!confirmed) return;

    try {
      await deleteEmployee(token, employee.id);
      showNotice(t('employees.deleted'));
      await loadEmployees();
    } catch (err) {
      setError(err.message || t('employees.errDelete'));
    }
  }

  const canSave =
    form.name.trim() &&
    (form.email.trim() || form.phone.trim()) &&
    form.password.length >= 8;

  return (
    <section className="employees-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t('employees.eyebrow')}</p>
          <h1>{t('employees.title')}</h1>
          <p>{t('employees.lead')}</p>
        </div>
        <div className="heading-actions">
          <button
            className="primary-button"
            onClick={() => setFormOpen((open) => !open)}
            disabled={saving}
          >
            <UserPlus size={16} /> {t('employees.add')}
          </button>
        </div>
      </div>

      {notice && <div className="employees-notice" role="status" aria-live="polite">{notice}</div>}
      {error && <div className="employees-error" role="alert" aria-live="assertive">{error}</div>}

      {formOpen && (
        <form className="panel employees-form" onSubmit={handleSubmit}>
          <h2 className="panel-title">{t('employees.formTitle')}</h2>
          <p className="panel-subtitle">{t('employees.formSubtitle')}</p>

          <div className="form-grid">
            <label>
              <span>{t('employees.name')}</span>
              <input
                className="input-control"
                value={form.name}
                onChange={(e) => updateForm('name', e.target.value)}
                required
                maxLength={100}
              />
            </label>

            <label>
              <span>{t('employees.role')}</span>
              <select
                className="select-control"
                value={form.role}
                onChange={(e) => updateForm('role', e.target.value)}
              >
                {ROLE_OPTIONS.map((role) => (
                  <option key={role} value={role}>
                    {t(`roles.${role}`)}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>{t('employees.email')}</span>
              <input
                className="input-control"
                type="email"
                value={form.email}
                onChange={(e) => updateForm('email', e.target.value)}
                placeholder={t('employees.emailOptional')}
              />
            </label>

            <label>
              <span>{t('employees.phone')}</span>
              <input
                className="input-control"
                value={form.phone}
                onChange={(e) => updateForm('phone', e.target.value)}
                placeholder="09XXXXXXXX"
              />
            </label>

            <label>
              <span>{t('employees.password')}</span>
              <div className="employee-password-wrap">
                <input
                  className="input-control"
                  type={showPassword ? 'text' : 'password'}
                  value={form.password}
                  onChange={(e) => updateForm('password', e.target.value)}
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  className="employee-password-toggle"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>
          </div>

          {formError && <p className="employees-error">{formError}</p>}

          <div className="form-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={() => {
                setFormOpen(false);
                setFormError('');
                setForm(EMPTY_FORM);
              }}
            >
              {t('common.cancel')}
            </button>
            <button
              className="primary-button"
              type="submit"
              disabled={!canSave}
            >
              {t('employees.create')}
            </button>
          </div>
        </form>
      )}

      <div className="panel table-panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">{t('employees.listTitle')}</h2>
            <p className="panel-subtitle">{t('employees.listSubtitle')}</p>
          </div>
          <span className="alert-count">
            {loading ? t('common.loadingEllipsis') : employees.length}
          </span>
        </div>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t('employees.name')}</th>
                <th>{t('employees.contact')}</th>
                <th>{t('employees.role')}</th>
                <th>{t('employees.status')}</th>
                <th>{t('employees.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <>
                  <tr><td colSpan="5"><span className="skeleton skeleton-cell" style={{ width: '60%', display: 'inline-block' }} /></td></tr>
                  <tr><td colSpan="5"><span className="skeleton skeleton-cell" style={{ width: '45%', display: 'inline-block' }} /></td></tr>
                  <tr><td colSpan="5"><span className="skeleton skeleton-cell" style={{ width: '70%', display: 'inline-block' }} /></td></tr>
                </>
              )}

              {!loading && employees.map((employee) => (
                <tr key={employee.id}>
                  <td><span className="table-primary">{employee.name}</span></td>
                  <td>
                    <span className="table-secondary">
                      {employee.email || employee.phone || '—'}
                    </span>
                  </td>
                  <td>
                    <select
                      className="select-control role-select"
                      value={employee.role}
                      onChange={(e) =>
                        handleRoleChange(employee.id, e.target.value)
                      }
                    >
                      {ROLE_OPTIONS.map((role) => (
                        <option key={role} value={role}>
                          {t(`roles.${role}`)}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <span
                      className={`status ${
                        employee.isActive ? 'paid' : 'cancelled'
                      }`}
                    >
                      {employee.isActive
                        ? t('employees.active')
                        : t('employees.inactive')}
                    </span>
                  </td>
                  <td>
                    <div className="employees-actions">
                      <button
                        type="button"
                        className="secondary-button small"
                        onClick={() => handleToggleActive(employee)}
                      >
                        {employee.isActive
                          ? t('employees.deactivate')
                          : t('employees.activate')}
                      </button>
                      <button
                        type="button"
                        className="secondary-button small"
                        onClick={() => handleResetPassword(employee)}
                        title={t('employees.resetPassword')}
                      >
                        <KeyRound size={14} />
                      </button>
                      <button
                        type="button"
                        className="secondary-button small danger"
                        onClick={() => handleDelete(employee)}
                        title={t('employees.delete')}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}

              {!loading && employees.length === 0 && (                <tr>
                  <td colSpan="5" className="empty-state">
                    <ShieldCheck size={18} /> {t('employees.empty')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
