/**
 * Key contacts (client people) stored in localStorage.
 * Linked to LoB and/or ministry for the hybrid Clients page.
 */

const CONTACTS_KEY = 'advisory-contacts'

export type Contact = {
  id: string
  name: string
  role: string
  email: string
  phone?: string
  lobId?: string
  ministrySk?: string
  notes?: string
}

function loadContacts(): Contact[] {
  try {
    const raw = localStorage.getItem(CONTACTS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed : []
    }
  } catch (_) {}
  return []
}

function saveContacts(data: Contact[]) {
  try {
    localStorage.setItem(CONTACTS_KEY, JSON.stringify(data))
  } catch (_) {}
}

export function getContacts(): Contact[] {
  return loadContacts()
}

export function getContactsByLob(lobId: string): Contact[] {
  return getContacts().filter(c => c.lobId === lobId)
}

export function getContactsByMinistry(ministrySk: string): Contact[] {
  return getContacts().filter(c => c.ministrySk === ministrySk)
}

export function createContact(c: Omit<Contact, 'id'>): void {
  const list = loadContacts()
  const id = 'contact-' + Date.now()
  list.push({ ...c, id })
  saveContacts(list)
}

export function updateContact(id: string, c: Partial<Contact>): void {
  const list = loadContacts()
  const idx = list.findIndex(x => x.id === id)
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...c }
    saveContacts(list)
  }
}

export function deleteContact(id: string): void {
  saveContacts(loadContacts().filter(x => x.id !== id))
}
