import { useState, type FC } from 'react';
import { useNavigate } from 'react-router-dom';
import { showToast } from '../shared/Toast';
import { useCompanies, useDeals, useUsers } from '../../lib/queries';
import { useCreateCustomer } from '../../lib/mutations';
import { useAuth } from '../../context/AuthContext';
import { duplicateText, findDuplicate } from '../../lib/customerMatch';
import { DEFAULT_ENTITY_TYPE, ENTITY_TYPE_LABELS, type EntityType } from '../../types/company';

export const NewCustomerModal: FC<{ initialName?: string; onClose: () => void }> = ({ initialName = '', onClose }) => {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'ADMIN';
  const companiesQ = useCompanies();
  const dealsQ = useDeals();
  const usersQ = useUsers(isAdmin);
  const create = useCreateCustomer();
  const [name, setName] = useState(initialName);
  const [entityType, setEntityType] = useState<EntityType>(DEFAULT_ENTITY_TYPE);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');

  const dup = findDuplicate({ name, phone }, {
    companies: companiesQ.data ?? [], deals: dealsQ.data ?? [], meId: currentUser?.id, isAdmin, users: usersQ.data,
  });

  const open = (id: string) => { onClose(); navigate(`/customers/${id}`); };
  const save = () => {
    if (!name.trim()) return showToast('Enter the customer’s name');
    if (email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return showToast('That email doesn’t look right');
    create.mutate({
      name: name.trim(), entityType,
      contactPhone: phone.replace(/\D/g, '').slice(-10) || null, contactEmail: email.trim() || null,
    }, { onSuccess: ({ company }) => { showToast(`${company.name} added`); open(company.id); } });
  };

  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className="modal" role="dialog" aria-label="New customer" style={{ maxWidth: 480 }}>
        <div style={{ padding: '15px 18px 9px' }}><div className="lbl">New customer</div></div>
        <div style={{ padding: '0 18px 12px', display: 'flex', flexDirection: 'column', gap: 9 }}>
          <label><div className="lbl">Name</div>
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Registered name" style={{ width: '100%', marginTop: 4 }} />
          </label>
          <label><div className="lbl">Entity type</div>
            <select value={entityType} onChange={(e) => setEntityType(e.target.value as EntityType)} style={{ width: '100%', marginTop: 4 }}>
              {(Object.keys(ENTITY_TYPE_LABELS) as EntityType[]).map((k) => <option key={k} value={k}>{ENTITY_TYPE_LABELS[k]}</option>)}
            </select>
          </label>
          <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap' }}>
            <label style={{ flex: '1 1 150px' }}><div className="lbl">Mobile</div>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="10 digits" style={{ width: '100%', marginTop: 4 }} />
            </label>
            <label style={{ flex: '1 1 190px' }}><div className="lbl">Email</div>
              <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" style={{ width: '100%', marginTop: 4 }} />
            </label>
          </div>
          {dup && (
            <div role="status" style={{ fontSize: 12, padding: '8px 10px', borderRadius: 8, background: '#FBF3E4', color: '#7A5A12', lineHeight: 1.5 }}>
              <b>{dup.company.name}</b> — {duplicateText(dup)}{' '}
              {dup.holder !== 'other' && <button className="lnk" onClick={() => open(dup.company.id)}>Open it</button>}
            </div>
          )}
        </div>
        <div style={{ padding: '11px 18px', borderTop: '1px solid var(--line)', display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button className="btn gh" onClick={onClose}>Cancel</button>
          <button className="btn pri" disabled={create.isPending} onClick={save}>{dup ? 'Add anyway' : 'Add customer'}</button>
        </div>
      </div>
    </>
  );
};
