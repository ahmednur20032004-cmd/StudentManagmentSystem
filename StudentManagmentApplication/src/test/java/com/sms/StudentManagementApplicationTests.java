package com.sms;

import com.sms.entity.Attendance;
import com.sms.entity.Marks;
import com.sms.entity.Student;
import com.sms.repository.AttendanceRepository;
import com.sms.repository.MarksRepository;
import com.sms.service.StudentService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
class StudentManagementApplicationTests {

    @Autowired
    private StudentService studentService;

    @Autowired
    private AttendanceRepository attendanceRepository;

    @Autowired
    private MarksRepository marksRepository;

    @Test
    void contextLoads() {
    }

    @Test
    @Transactional
    void studentRecordsCanBeCreatedUpdatedAndDeletedWithRelatedRecords() {
        Student student = new Student(null, "Jordan Lee", "jordan@example.edu", null, "STU-1001", "Grade 10");
        Student created = studentService.addStudent(student);

        assertTrue(created.getId() > 0);
        assertEquals("Jordan Lee", studentService.getStudentById(created.getId()).getName());

        Attendance attendance = new Attendance(null, created, LocalDate.now(), "Present");
        attendanceRepository.save(attendance);
        marksRepository.save(new Marks(null, created, "Math", 87.0, 100.0));

        Student changes = new Student(null, "Jordan Lee", "jordan@example.edu", null, "STU-1001", "Grade 11");
        assertEquals("Grade 11", studentService.updateStudent(created.getId(), changes).getClassName());

        studentService.deleteStudent(created.getId());

        assertTrue(studentService.getAllStudents().stream().noneMatch(item -> item.getId().equals(created.getId())));
        assertTrue(attendanceRepository.findByStudentId(created.getId()).isEmpty());
        assertTrue(marksRepository.findByStudentId(created.getId()).isEmpty());
    }

    @Test
    @Transactional
    void studentEmailMustBeUniqueAndRequiredFieldsMustBePresent() {
        studentService.addStudent(new Student(null, "Jordan Lee", "jordan@example.edu", null, "STU-1001", "Grade 10"));

        assertThrows(IllegalArgumentException.class, () -> studentService.addStudent(
                new Student(null, "Taylor Kim", "jordan@example.edu", null, "STU-1002", "Grade 10")));
        assertThrows(IllegalArgumentException.class, () -> studentService.addStudent(
                new Student(null, "Taylor Kim", "taylor@example.edu", null, " ", "Grade 10")));
    }
}
