(() => {
    const dialog = document.getElementById('student-dialog');
    const form = document.getElementById('student-form');
    const title = document.getElementById('dialog-title');
    const submit = document.getElementById('save-student');
    const fields = {
        name: document.getElementById('student-name'),
        email: document.getElementById('student-email'),
        roll: document.getElementById('student-roll'),
        className: document.getElementById('student-class')
    };

    const openForNewStudent = () => {
        form.action = '/students';
        form.reset();
        title.textContent = 'Add a student';
        submit.textContent = 'Add student';
        dialog.showModal();
        fields.name.focus();
    };

    document.getElementById('open-add').addEventListener('click', openForNewStudent);
    const emptyAddButton = document.getElementById('open-add-empty');
    if (emptyAddButton) emptyAddButton.addEventListener('click', openForNewStudent);

    document.querySelectorAll('.edit-student').forEach((button) => {
        button.addEventListener('click', () => {
            form.action = `/students/${encodeURIComponent(button.dataset.id)}/update`;
            fields.name.value = button.dataset.name;
            fields.email.value = button.dataset.email;
            fields.roll.value = button.dataset.roll;
            fields.className.value = button.dataset.class;
            title.textContent = 'Edit student';
            submit.textContent = 'Save changes';
            dialog.showModal();
            fields.name.focus();
        });
    });

    const closeDialog = () => dialog.close();
    document.getElementById('close-dialog').addEventListener('click', closeDialog);
    document.getElementById('cancel-dialog').addEventListener('click', closeDialog);

    document.addEventListener('keydown', (event) => {
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
            event.preventDefault();
            document.getElementById('student-search').focus();
        }
    });
})();
