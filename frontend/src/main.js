import { createClient } from '@supabase/supabase-js';
import './style.css';

const config = {
  url: import.meta.env.VITE_SUPABASE_URL?.trim(),
  anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
};

const configurationMessage = document.querySelector('#configuration-message');
const loginView = document.querySelector('#login-view');
const appView = document.querySelector('#app-view');
const authMessage = document.querySelector('#auth-message');
const notice = document.querySelector('#notice');
const studentForm = document.querySelector('#student-form');
const studentDialog = document.querySelector('#student-dialog');
const formError = document.querySelector('#form-error');
const loginButton = document.querySelector('#login-button');
const saveButton = document.querySelector('#save-student');

let supabase;
let students = [];
let editingStudentId = null;
let noticeTimeout;

if (!config.url || !config.anonKey) {
  configurationMessage.hidden = false;
  configurationMessage.textContent = 'Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to frontend/.env.local, then restart the development server.';
} else {
  try {
    new URL(config.url);
    supabase = createClient(config.url, config.anonKey);
    start();
  } catch {
    configurationMessage.hidden = false;
    configurationMessage.textContent = 'VITE_SUPABASE_URL is invalid. Check the Supabase project URL in your environment settings.';
  }
}

async function start() {
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;

    if (data.session) {
      await acceptSession(data.session.user);
    } else {
      showLogin();
    }
  } catch (error) {
    showAuthError(error.message || 'Could not connect to Supabase.');
    showLogin();
  }

  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT' || !session) {
      showLogin();
    }
  });
}

document.querySelector('#login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const buttonLabel = loginButton.textContent;
  loginButton.disabled = true;
  loginButton.textContent = 'Signing in…';
  clearAuthError();

  try {
    const form = new FormData(event.currentTarget);
    const { data, error } = await supabase.auth.signInWithPassword({
      email: String(form.get('email')).trim(),
      password: String(form.get('password'))
    });

    if (error) {
      showAuthError(error.message);
      return;
    }

    await acceptSession(data.user);
  } catch (error) {
    showAuthError(error.message || 'Could not sign in. Check your connection and try again.');
  } finally {
    loginButton.disabled = false;
    loginButton.textContent = buttonLabel;
  }
});

document.querySelector('#sign-out').addEventListener('click', async () => {
  const { error } = await supabase.auth.signOut();
  if (error) showNotice(error.message, 'error');
  else {
    showLogin();
  }
});

document.querySelector('#open-add').addEventListener('click', openNewStudentDialog);
document.querySelector('#open-add-empty').addEventListener('click', openNewStudentDialog);
document.querySelector('#close-dialog').addEventListener('click', () => studentDialog.close());
document.querySelector('#cancel-dialog').addEventListener('click', () => studentDialog.close());
document.querySelector('#student-search').addEventListener('input', renderStudents);
studentForm.addEventListener('submit', saveStudent);

document.addEventListener('keydown', (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    document.querySelector('#student-search').focus();
  }
});

async function acceptSession(user) {
  if (user?.app_metadata?.role !== 'admin') {
    await supabase.auth.signOut({ scope: 'local' });
    showLogin();
    showAuthError('This account is not an administrator. Contact your Supabase project owner.');
    return;
  }

  document.querySelector('#admin-email').textContent = user.email || 'Administrator';
  appView.hidden = false;
  loginView.hidden = true;
  await loadStudents();
}

function showLogin() {
  appView.hidden = true;
  loginView.hidden = false;
}

function showAuthError(message) {
  authMessage.textContent = message;
  authMessage.hidden = false;
}

function clearAuthError() {
  authMessage.textContent = '';
  authMessage.hidden = true;
}

async function loadStudents() {
  try {
    const { data, error } = await supabase
      .from('students')
      .select('id, name, email, roll_number, class_name, created_at')
      .order('created_at', { ascending: false });

    if (error) {
      showNotice(error.message, 'error');
      return;
    }

    students = data || [];
    renderStudents();
  } catch (error) {
    showNotice(error.message || 'Could not load student records.', 'error');
  }
}

function renderStudents() {
  const query = document.querySelector('#student-search').value.trim().toLocaleLowerCase();
  const visibleStudents = students.filter((student) =>
    [student.name, student.email, student.roll_number, student.class_name]
      .some((value) => value?.toLocaleLowerCase().includes(query))
  );
  const rows = visibleStudents.map((student, index) => createStudentRow(student, index));
  document.querySelector('#student-rows').replaceChildren(...rows);

  const classCount = new Set(students.map((student) => student.class_name)).size;
  document.querySelector('#student-count').textContent = students.length;
  document.querySelector('#nav-count').textContent = students.length;
  document.querySelector('#class-count').textContent = classCount;
  document.querySelector('#visible-count').textContent = visibleStudents.length;
  document.querySelector('#footer-count').textContent = students.length;

  const isEmpty = visibleStudents.length === 0;
  document.querySelector('#empty-state').hidden = !isEmpty;
  document.querySelector('#empty-title').textContent = students.length === 0
    ? 'Your student directory is empty'
    : 'No students found';
  document.querySelector('#empty-copy').textContent = students.length === 0
    ? 'Add your first student to get started.'
    : 'Try a different search term.';
  document.querySelector('#open-add-empty').hidden = students.length !== 0;
}

function createStudentRow(student, index) {
  const row = document.createElement('tr');
  const studentCell = document.createElement('td');
  const identity = document.createElement('div');
  identity.className = 'student-cell';
  const avatar = document.createElement('div');
  avatar.className = `avatar avatar-${index % 5}`;
  avatar.textContent = student.name?.trim().charAt(0).toUpperCase() || '?';
  const details = document.createElement('div');
  const name = document.createElement('strong');
  name.textContent = student.name;
  const emailSmall = document.createElement('small');
  emailSmall.textContent = student.email;
  details.append(name, emailSmall);
  identity.append(avatar, details);
  studentCell.append(identity);

  const rollCell = document.createElement('td');
  const roll = document.createElement('span');
  roll.className = 'roll-badge';
  roll.textContent = student.roll_number;
  rollCell.append(roll);

  const classCell = document.createElement('td');
  const classBadge = document.createElement('span');
  classBadge.className = 'class-badge';
  classBadge.textContent = student.class_name;
  classCell.append(classBadge);

  const emailCell = document.createElement('td');
  emailCell.className = 'email-cell';
  emailCell.textContent = student.email;

  const actionsCell = document.createElement('td');
  actionsCell.className = 'row-actions';
  const editButton = document.createElement('button');
  editButton.className = 'icon-button';
  editButton.type = 'button';
  editButton.setAttribute('aria-label', `Edit ${student.name}`);
  editButton.textContent = '✎';
  editButton.addEventListener('click', () => openEditStudentDialog(student));
  const deleteButton = document.createElement('button');
  deleteButton.className = 'icon-button delete-button';
  deleteButton.type = 'button';
  deleteButton.setAttribute('aria-label', `Delete ${student.name}`);
  deleteButton.textContent = '×';
  deleteButton.addEventListener('click', () => deleteStudent(student));
  actionsCell.append(editButton, deleteButton);

  row.append(studentCell, rollCell, classCell, emailCell, actionsCell);
  return row;
}

function openNewStudentDialog() {
  editingStudentId = null;
  studentForm.reset();
  formError.hidden = true;
  document.querySelector('#dialog-title').textContent = 'Add a student';
  saveButton.textContent = 'Add student';
  studentDialog.showModal();
  document.querySelector('#student-name').focus();
}

function openEditStudentDialog(student) {
  editingStudentId = student.id;
  formError.hidden = true;
  document.querySelector('#student-name').value = student.name;
  document.querySelector('#student-email').value = student.email;
  document.querySelector('#student-roll').value = student.roll_number;
  document.querySelector('#student-class').value = student.class_name;
  document.querySelector('#dialog-title').textContent = 'Edit student';
  saveButton.textContent = 'Save changes';
  studentDialog.showModal();
  document.querySelector('#student-name').focus();
}

async function saveStudent(event) {
  event.preventDefault();
  const buttonLabel = editingStudentId ? 'Save changes' : 'Add student';
  saveButton.disabled = true;
  saveButton.textContent = 'Saving…';
  formError.hidden = true;

  try {
    const form = new FormData(studentForm);
    const student = {
      name: String(form.get('name')).trim(),
      email: String(form.get('email')).trim(),
      roll_number: String(form.get('rollNumber')).trim(),
      class_name: String(form.get('className')).trim()
    };
    const request = editingStudentId
      ? supabase.from('students').update(student).eq('id', editingStudentId).select('id').single()
      : supabase.from('students').insert(student).select('id').single();
    const { error } = await request;

    if (error) {
      formError.textContent = error.code === '23505'
        ? 'A student with this email address already exists.'
        : error.message;
      formError.hidden = false;
      return;
    }

    studentDialog.close();
    showNotice(editingStudentId ? 'Student details updated.' : 'Student added successfully.', 'success');
    editingStudentId = null;
    await loadStudents();
  } catch (error) {
    formError.textContent = error.message || 'Could not save this student.';
    formError.hidden = false;
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = buttonLabel;
  }
}

async function deleteStudent(student) {
  if (!window.confirm(`Delete ${student.name} from the student directory?`)) return;

  try {
    const { error } = await supabase.from('students').delete().eq('id', student.id).select('id').single();
    if (error) {
      showNotice(error.message, 'error');
      return;
    }

    showNotice('Student deleted.', 'success');
    await loadStudents();
  } catch (error) {
    showNotice(error.message || 'Could not delete this student.', 'error');
  }
}

function showNotice(message, type) {
  window.clearTimeout(noticeTimeout);
  notice.textContent = message;
  notice.className = `notice notice-${type}`;
  notice.hidden = false;
  noticeTimeout = window.setTimeout(() => {
    notice.hidden = true;
  }, 5000);
}
