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
const marksDialog = document.querySelector('#marks-dialog');
const marksForm = document.querySelector('#marks-form');
const marksFormError = document.querySelector('#marks-form-error');
const saveMarksButton = document.querySelector('#save-marks');

let supabase;
let students = [];
let editingStudentId = null;
let editingMarksId = null;
let attendanceByStudent = new Map();
let marksRecords = [];
let noticeTimeout;

document.querySelector('#attendance-date').value = todayLocal();
document.querySelector('#marks-date').value = todayLocal();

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
document.querySelectorAll('[data-page]').forEach((link) => {
  link.addEventListener('click', () => setPage(link.dataset.page));
});
window.addEventListener('hashchange', () => setPage(window.location.hash.slice(1)));
document.querySelector('#attendance-date').addEventListener('change', loadAttendance);
document.querySelector('#save-attendance').addEventListener('click', saveAttendance);
document.querySelector('#open-add-mark').addEventListener('click', openNewMarksDialog);
document.querySelector('#open-add-mark-empty').addEventListener('click', openNewMarksDialog);
document.querySelector('#close-marks-dialog').addEventListener('click', () => marksDialog.close());
document.querySelector('#cancel-marks-dialog').addEventListener('click', () => marksDialog.close());
document.querySelector('#marks-search').addEventListener('input', renderMarks);
marksForm.addEventListener('submit', saveMarks);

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
  await Promise.all([loadAttendance(), loadMarks()]);
  setPage(window.location.hash.slice(1) || 'students');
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
    populateMarksStudentOptions();
    renderStudents();
  } catch (error) {
    showNotice(error.message || 'Could not load student records.', 'error');
  }
}

function setPage(page) {
  const validPages = ['students', 'attendance', 'marks'];
  const selectedPage = validPages.includes(page) ? page : 'students';
  document.querySelectorAll('[data-page-content]').forEach((section) => {
    section.hidden = section.dataset.pageContent !== selectedPage;
  });
  document.querySelectorAll('[data-page]').forEach((link) => {
    const active = link.dataset.page === selectedPage;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  document.querySelector('#breadcrumb-page').textContent =
    selectedPage.charAt(0).toUpperCase() + selectedPage.slice(1);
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
    await Promise.all([loadAttendance(), loadMarks()]);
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
    await Promise.all([loadAttendance(), loadMarks()]);
  } catch (error) {
    showNotice(error.message || 'Could not delete this student.', 'error');
  }

  async function loadAttendance() {
    const date = document.querySelector('#attendance-date').value;
    if (!date) return;

    try {
      const { data, error } = await supabase
        .from('attendance_records')
        .select('student_id, status')
        .eq('attendance_date', date);

      if (error) {
        showNotice(error.message, 'error');
        return;
      }

      attendanceByStudent = new Map((data || []).map((record) => [record.student_id, record.status]));
      renderAttendance();
    } catch (error) {
      showNotice(error.message || 'Could not load attendance.', 'error');
    }
  }

  function renderAttendance() {
    const body = document.querySelector('#attendance-rows');
    const rows = students.map((student, index) => {
      const row = document.createElement('tr');
      const studentCell = document.createElement('td');
      studentCell.append(createStudentIdentity(student, index));

      const rollCell = document.createElement('td');
      rollCell.textContent = student.roll_number;

      const classCell = document.createElement('td');
      classCell.append(createClassBadge(student.class_name));

      const statusCell = document.createElement('td');
      const status = document.createElement('select');
      status.className = 'status-select';
      status.setAttribute('aria-label', `Attendance status for ${student.name}`);
      const unmarked = document.createElement('option');
      unmarked.value = '';
      unmarked.textContent = 'Not marked';
      status.append(unmarked);
      ['Present', 'Absent'].forEach((value) => {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = value;
        status.append(option);
      });
      status.value = attendanceByStudent.get(student.id) || '';
      status.addEventListener('change', renderAttendanceSummary);
      statusCell.append(status);

      row.append(studentCell, rollCell, classCell, statusCell);
      return row;
    });
    body.replaceChildren(...rows);

    const isEmpty = students.length === 0;
    document.querySelector('#attendance-empty').hidden = !isEmpty;
    document.querySelector('#save-attendance').disabled = isEmpty;
    document.querySelector('#attendance-footer-date').textContent =
      formatDate(document.querySelector('#attendance-date').value);
    renderAttendanceSummary();
  }

  function renderAttendanceSummary() {
    const statuses = [...document.querySelectorAll('#attendance-rows .status-select')]
      .map((select) => select.value);
    document.querySelector('#attendance-total').textContent = students.length;
    document.querySelector('#attendance-present').textContent =
      statuses.filter((status) => status === 'Present').length;
    document.querySelector('#attendance-absent').textContent =
      statuses.filter((status) => status === 'Absent').length;
  }

  async function saveAttendance() {
    const date = document.querySelector('#attendance-date').value;
    if (!date || students.length === 0) return;

    const selections = [...document.querySelectorAll('#attendance-rows .status-select')];
    if (selections.some((select) => !select.value)) {
      showNotice('Mark every student as present or absent before saving attendance.', 'error');
      return;
    }

    const records = selections
      .map((select, index) => ({
        student_id: students[index].id,
        attendance_date: date,
        status: select.value
      }));

    try {
      const { error } = await supabase
        .from('attendance_records')
        .upsert(records, { onConflict: 'student_id,attendance_date' });
      if (error) {
        showNotice(error.message, 'error');
        return;
      }

      attendanceByStudent = new Map(records.map((record) => [record.student_id, record.status]));
      renderAttendance();
      showNotice('Attendance saved.', 'success');
    } catch (error) {
      showNotice(error.message || 'Could not save attendance.', 'error');
    }
  }

  function populateMarksStudentOptions() {
    const select = document.querySelector('#marks-student');
    const options = students.map((student) => {
      const option = document.createElement('option');
      option.value = student.id;
      option.textContent = `${student.name} · ${student.class_name}`;
      return option;
    });
    select.replaceChildren(...options);
    document.querySelector('#open-add-mark').disabled = students.length === 0;
    document.querySelector('#open-add-mark-empty').disabled = students.length === 0;
  }

  async function loadMarks() {
    try {
      const { data, error } = await supabase
        .from('marks')
        .select('id, student_id, subject, marks_obtained, max_marks, assessment_date, created_at')
        .order('assessment_date', { ascending: false });

      if (error) {
        showNotice(error.message, 'error');
        return;
      }

      marksRecords = data || [];
      renderMarks();
    } catch (error) {
      showNotice(error.message || 'Could not load marks.', 'error');
    }
  }

  function renderMarks() {
    const query = document.querySelector('#marks-search').value.trim().toLocaleLowerCase();
    const studentById = new Map(students.map((student) => [student.id, student]));
    const visibleRecords = marksRecords.filter((record) => {
      const student = studentById.get(record.student_id);
      return [student?.name, student?.class_name, record.subject]
        .some((value) => value?.toLocaleLowerCase().includes(query));
    });

    const rows = visibleRecords.map((record, index) => createMarksRow(
      record,
      studentById.get(record.student_id),
      index
    ));
    document.querySelector('#marks-rows').replaceChildren(...rows);
    document.querySelector('#marks-count').textContent = marksRecords.length;
    document.querySelector('#visible-marks-count').textContent = visibleRecords.length;
    document.querySelector('#footer-marks-count').textContent = marksRecords.length;

    const average = marksRecords.length
      ? marksRecords.reduce((sum, record) => sum + (Number(record.marks_obtained) / Number(record.max_marks)), 0)
        / marksRecords.length * 100
      : null;
    document.querySelector('#marks-average').textContent = average === null ? '—' : `${average.toFixed(1)}%`;

    const isEmpty = visibleRecords.length === 0;
    document.querySelector('#marks-empty').hidden = !isEmpty;
    document.querySelector('#marks-empty-title').textContent = marksRecords.length === 0
      ? 'No marks recorded'
      : 'No results found';
    document.querySelector('#marks-empty-copy').textContent = students.length === 0
      ? 'Add students before recording assessment results.'
      : marksRecords.length === 0
        ? 'Add the first assessment result for a student.'
        : 'Try a different search term.';
    document.querySelector('#open-add-mark-empty').hidden = students.length === 0;
  }

  function createMarksRow(record, student, index) {
    const row = document.createElement('tr');
    const studentCell = document.createElement('td');
    studentCell.append(createStudentIdentity(student || { name: 'Unknown student', email: '' }, index));

    const classCell = document.createElement('td');
    classCell.append(createClassBadge(student?.class_name || '—'));

    const subjectCell = document.createElement('td');
    subjectCell.textContent = record.subject;

    const scoreCell = document.createElement('td');
    scoreCell.textContent = `${formatScore(record.marks_obtained)} / ${formatScore(record.max_marks)}`;

    const dateCell = document.createElement('td');
    dateCell.textContent = formatDate(record.assessment_date);

    const actionsCell = document.createElement('td');
    actionsCell.className = 'row-actions';
    const editButton = document.createElement('button');
    editButton.className = 'icon-button';
    editButton.type = 'button';
    editButton.setAttribute('aria-label', `Edit ${record.subject} marks`);
    editButton.textContent = '✎';
    editButton.addEventListener('click', () => openEditMarksDialog(record));
    const deleteButton = document.createElement('button');
    deleteButton.className = 'icon-button delete-button';
    deleteButton.type = 'button';
    deleteButton.setAttribute('aria-label', `Delete ${record.subject} marks`);
    deleteButton.textContent = '×';
    deleteButton.addEventListener('click', () => deleteMarks(record));
    actionsCell.append(editButton, deleteButton);

    row.append(studentCell, classCell, subjectCell, scoreCell, dateCell, actionsCell);
    return row;
  }

  function openNewMarksDialog() {
    if (students.length === 0) return;
    editingMarksId = null;
    marksForm.reset();
    document.querySelector('#marks-date').value = todayLocal();
    marksFormError.hidden = true;
    document.querySelector('#marks-dialog-title').textContent = 'Add marks';
    saveMarksButton.textContent = 'Add marks';
    marksDialog.showModal();
    document.querySelector('#marks-student').focus();
  }

  function openEditMarksDialog(record) {
    editingMarksId = record.id;
    marksFormError.hidden = true;
    document.querySelector('#marks-student').value = record.student_id;
    document.querySelector('#marks-subject').value = record.subject;
    document.querySelector('#marks-obtained').value = record.marks_obtained;
    document.querySelector('#marks-maximum').value = record.max_marks;
    document.querySelector('#marks-date').value = record.assessment_date;
    document.querySelector('#marks-dialog-title').textContent = 'Edit marks';
    saveMarksButton.textContent = 'Save changes';
    marksDialog.showModal();
    document.querySelector('#marks-student').focus();
  }

  async function saveMarks(event) {
    event.preventDefault();
    const buttonLabel = editingMarksId ? 'Save changes' : 'Add marks';
    saveMarksButton.disabled = true;
    saveMarksButton.textContent = 'Saving…';
    marksFormError.hidden = true;

    try {
      const form = new FormData(marksForm);
      const marksObtained = Number(form.get('marksObtained'));
      const maxMarks = Number(form.get('maxMarks'));
      if (!Number.isFinite(marksObtained) || !Number.isFinite(maxMarks)
        || marksObtained < 0 || maxMarks <= 0 || marksObtained > maxMarks) {
        marksFormError.textContent = 'Enter valid marks; marks obtained must be between zero and the maximum.';
        marksFormError.hidden = false;
        return;
      }

      const record = {
        student_id: String(form.get('studentId')),
        subject: String(form.get('subject')).trim(),
        marks_obtained: marksObtained,
        max_marks: maxMarks,
        assessment_date: String(form.get('assessmentDate'))
      };
      const request = editingMarksId
        ? supabase.from('marks').update(record).eq('id', editingMarksId).select('id').single()
        : supabase.from('marks').insert(record).select('id').single();
      const { error } = await request;

      if (error) {
        marksFormError.textContent = error.message || 'Could not save marks.';
        marksFormError.hidden = false;
        return;
      }

      marksDialog.close();
      showNotice(editingMarksId ? 'Marks updated.' : 'Marks added.', 'success');
      editingMarksId = null;
      await loadMarks();
    } catch (error) {
      marksFormError.textContent = error.message || 'Could not save marks.';
      marksFormError.hidden = false;
    } finally {
      saveMarksButton.disabled = false;
      saveMarksButton.textContent = buttonLabel;
    }
  }

  async function deleteMarks(record) {
    if (!window.confirm(`Delete the ${record.subject} marks record?`)) return;

    try {
      const { error } = await supabase.from('marks').delete().eq('id', record.id).select('id').single();
      if (error) {
        showNotice(error.message, 'error');
        return;
      }

      showNotice('Marks deleted.', 'success');
      await loadMarks();
    } catch (error) {
      showNotice(error.message || 'Could not delete marks.', 'error');
    }
  }

  function createStudentIdentity(student, index) {
    const identity = document.createElement('div');
    identity.className = 'student-cell';
    const avatar = document.createElement('div');
    avatar.className = `avatar avatar-${index % 5}`;
    avatar.textContent = student.name?.trim().charAt(0).toUpperCase() || '?';
    const details = document.createElement('div');
    const name = document.createElement('strong');
    name.textContent = student.name;
    const email = document.createElement('small');
    email.textContent = student.email || '';
    details.append(name, email);
    identity.append(avatar, details);
    return identity;
  }

  function createClassBadge(className) {
    const badge = document.createElement('span');
    badge.className = 'class-badge';
    badge.textContent = className;
    return badge;
  }

  function todayLocal() {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${now.getFullYear()}-${month}-${day}`;
  }

  function formatDate(value) {
    if (!value) return '—';
    const [year, month, day] = value.split('-').map(Number);
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })
      .format(new Date(year, month - 1, day));
  }

  function formatScore(value) {
    return Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 });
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
