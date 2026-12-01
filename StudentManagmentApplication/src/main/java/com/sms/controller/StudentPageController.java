package com.sms.controller;

import com.sms.entity.Student;
import com.sms.service.StudentService;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

import java.util.List;
import java.util.Locale;
import java.util.NoSuchElementException;

@Controller
public class StudentPageController {

    private final StudentService studentService;

    public StudentPageController(StudentService studentService) {
        this.studentService = studentService;
    }

    @GetMapping("/")
    public String dashboard(@RequestParam(required = false) String query, Model model) {
        List<Student> students = studentService.getAllStudents();
        List<Student> filteredStudents = students;
        if (StringUtils.hasText(query)) {
            String search = query.trim().toLowerCase(Locale.ROOT);
            filteredStudents = students.stream()
                    .filter(student -> contains(student.getName(), search)
                            || contains(student.getEmail(), search)
                            || contains(student.getRollNumber(), search)
                            || contains(student.getClassName(), search))
                    .toList();
        }

        model.addAttribute("students", filteredStudents);
        model.addAttribute("studentCount", students.size());
        model.addAttribute("classCount", students.stream().map(Student::getClassName).distinct().count());
        model.addAttribute("query", query == null ? "" : query);
        return "dashboard";
    }

    @PostMapping("/students")
    public String addStudent(Student student, RedirectAttributes redirectAttributes) {
        try {
            studentService.addStudent(student);
            redirectAttributes.addFlashAttribute("success", "Student added successfully.");
        } catch (IllegalArgumentException exception) {
            redirectAttributes.addFlashAttribute("error", exception.getMessage());
        }
        return "redirect:/";
    }

    @PostMapping("/students/{id}/update")
    public String updateStudent(@PathVariable Long id, Student student, RedirectAttributes redirectAttributes) {
        try {
            studentService.updateStudent(id, student);
            redirectAttributes.addFlashAttribute("success", "Student details updated.");
        } catch (IllegalArgumentException exception) {
            redirectAttributes.addFlashAttribute("error", exception.getMessage());
        } catch (NoSuchElementException exception) {
            redirectAttributes.addFlashAttribute("error", "Student could not be found.");
        }
        return "redirect:/";
    }

    @PostMapping("/students/{id}/delete")
    public String deleteStudent(@PathVariable Long id, RedirectAttributes redirectAttributes) {
        try {
            studentService.deleteStudent(id);
            redirectAttributes.addFlashAttribute("success", "Student and associated attendance and marks were deleted.");
        } catch (NoSuchElementException exception) {
            redirectAttributes.addFlashAttribute("error", "Student could not be deleted.");
        }
        return "redirect:/";
    }

    private boolean contains(String value, String search) {
        return value != null && value.toLowerCase(Locale.ROOT).contains(search);
    }
}
