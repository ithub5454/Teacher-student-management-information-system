const express = require('express');
const router = express.Router();
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const multer = require('multer');
const { isTeacher } = require('../middleware/auth');
const path = require('path');

// Database connection
const db = new sqlite3.Database('./tsmis.db');

// Multer configuration
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'uploads/');
    },
    filename: (req, file, cb) => {
        cb(null, Date.now() + '-' + file.originalname);
    }
});

const upload = multer({ storage });

// Teacher login page
router.get('/login', (req, res) => {
    if (req.session.userType === 'teacher') {
        return res.redirect('/teacher/dashboard');
    }
    res.render('teacher/login');
});

// Teacher login POST
router.post('/login', (req, res) => {
    const { phone, password } = req.body;
    
    if (!phone || !password) {
        return res.render('teacher/login', { error: 'Phone and password are required' });
    }
    
    db.get('SELECT * FROM teachers WHERE phone = ?', [phone], (err, teacher) => {
        if (err) {
            return res.render('teacher/login', { error: 'Database error' });
        }
        
        if (!teacher) {
            return res.render('teacher/login', { error: 'Invalid phone or password' });
        }
        
        if (!teacher.approved) {
            return res.render('teacher/login', { error: 'Your account is not approved yet. Please contact administrator.' });
        }
        
        const validPassword = bcrypt.compareSync(password, teacher.password);
        
        if (!validPassword) {
            return res.render('teacher/login', { error: 'Invalid phone or password' });
        }
        
        req.session.user = teacher;
        req.session.userType = 'teacher';
        res.redirect('/teacher/dashboard');
    });
});

// Teacher dashboard
router.get('/dashboard', isTeacher, (req, res) => {
    const teacherId = req.session.user.id;
    
    // Get dashboard statistics
    db.get('SELECT COUNT(*) as count FROM students WHERE teacher_id = ? AND approved = 1', [teacherId], (err, studentCount) => {
        if (err) console.error(err);
        
        db.get('SELECT COUNT(*) as count FROM quizzes WHERE teacher_id = ?', [teacherId], (err, quizCount) => {
            if (err) console.error(err);
            
            db.get('SELECT COUNT(*) as count FROM assignments WHERE teacher_id = ?', [teacherId], (err, assignmentCount) => {
                if (err) console.error(err);
                
                db.get('SELECT COUNT(*) as count FROM materials WHERE teacher_id = ?', [teacherId], (err, materialCount) => {
                    if (err) console.error(err);
                    
                    db.get('SELECT COUNT(*) as count FROM students WHERE teacher_id = ? AND approved = 0', [teacherId], (err, pendingStudents) => {
                        if (err) console.error(err);
                        
                        res.render('teacher/dashboard', {
                            stats: {
                                students: studentCount ? studentCount.count : 0,
                                quizzes: quizCount ? quizCount.count : 0,
                                assignments: assignmentCount ? assignmentCount.count : 0,
                                materials: materialCount ? materialCount.count : 0,
                                pendingStudents: pendingStudents ? pendingStudents.count : 0
                            },
                            teacher: req.session.user
                        });
                    });
                });
            });
        });
    });
});

// Manage students
router.get('/students', isTeacher, (req, res) => {
    const teacherId = req.session.user.id;
    
    db.all(`
        SELECT s.*, l.level_name 
        FROM students s 
        JOIN levels l ON s.level_id = l.id 
        WHERE s.teacher_id = ? 
        ORDER BY s.name
    `, [teacherId], (err, students) => {
        if (err) {
            return res.render('teacher/students', { error: 'Error loading students' });
        }
        
        res.render('teacher/students', { students });
    });
});

// Approve student
router.post('/students/:id/approve', isTeacher, (req, res) => {
    const studentId = req.params.id;
    const teacherId = req.session.user.id;
    
    db.run('UPDATE students SET approved = 1 WHERE id = ? AND teacher_id = ?', [studentId, teacherId], (err) => {
        if (err) {
            return res.redirect('/teacher/students');
        }
        
        res.redirect('/teacher/students');
    });
});

// Reject student
router.post('/students/:id/reject', isTeacher, (req, res) => {
    const studentId = req.params.id;
    const teacherId = req.session.user.id;
    
    db.run('DELETE FROM students WHERE id = ? AND teacher_id = ?', [studentId, teacherId], (err) => {
        if (err) {
            return res.redirect('/teacher/students');
        }
        
        res.redirect('/teacher/students');
    });
});

// Manage quizzes
router.get('/quizzes', isTeacher, (req, res) => {
    const teacherId = req.session.user.id;
    
    db.all(`
        SELECT q.*, l.level_name, s.subject_name,
               (SELECT COUNT(*) FROM questions WHERE quiz_id = q.id) as question_count
        FROM quizzes q
        JOIN levels l ON q.level_id = l.id
        JOIN subjects s ON q.subject_id = s.id
        WHERE q.teacher_id = ?
        ORDER BY q.created_at DESC
    `, [teacherId], (err, quizzes) => {
        if (err) {
            return res.render('teacher/quizzes', { error: 'Error loading quizzes' });
        }
        
        // Get only the levels assigned to this teacher
        db.all(`
            SELECT DISTINCT l.* 
            FROM teacher_subjects ts
            JOIN levels l ON ts.level_id = l.id
            WHERE ts.teacher_id = ?
            ORDER BY l.level_name
        `, [teacherId], (err, levels) => {
            if (err) {
                return res.render('teacher/quizzes', { quizzes: [], levels: [] });
            }
            
            // Get only the subjects assigned to this teacher
            db.all(`
                SELECT DISTINCT s.* 
                FROM teacher_subjects ts
                JOIN subjects s ON ts.subject_id = s.id
                WHERE ts.teacher_id = ?
                ORDER BY s.subject_name
            `, [teacherId], (err, subjects) => {
                if (err) {
                    return res.render('teacher/quizzes', { quizzes, levels, subjects: [] });
                }
                
                res.render('teacher/quizzes', { quizzes, levels, subjects });
            });
        });
    });
});

// Create quiz
router.post('/quizzes', isTeacher, (req, res) => {
    const teacherId = req.session.user.id;
    const { level_id, subject_id, quiz_name, total_marks } = req.body;
    
    if (!level_id || !subject_id || !quiz_name || !total_marks) {
        return res.redirect('/teacher/quizzes');
    }
    
    db.run(
        'INSERT INTO quizzes (teacher_id, level_id, subject_id, quiz_name, total_marks) VALUES (?, ?, ?, ?, ?)',
        [teacherId, level_id, subject_id, quiz_name, total_marks],
        function(err) {
            if (err) {
                return res.redirect('/teacher/quizzes');
            }
            
            res.redirect(`/teacher/quizzes/${this.lastID}/questions`);
        }
    );
});

// Add questions to quiz
router.get('/quizzes/:id/questions', isTeacher, (req, res) => {
    const quizId = req.params.id;
    const teacherId = req.session.user.id;
    
    // Verify quiz belongs to teacher and get level/subject names
    db.get(`
        SELECT q.*, l.level_name, s.subject_name
        FROM quizzes q
        JOIN levels l ON q.level_id = l.id
        JOIN subjects s ON q.subject_id = s.id
        WHERE q.id = ? AND q.teacher_id = ?
    `, [quizId, teacherId], (err, quiz) => {
        if (err || !quiz) {
            return res.redirect('/teacher/quizzes');
        }
        
        db.all('SELECT *, (SELECT SUM(marks) FROM questions WHERE quiz_id = ?) as total_quiz_marks', [quizId], (err, questions) => {
            if (err) {
                return res.render('teacher/questions', { quiz, questions: [] });
            }
            
            // Calculate total marks for the quiz summary
            const totalQuizMarks = questions.reduce((sum, q) => sum + (q.marks || 0), 0);
            
            res.render('teacher/questions', { quiz, questions, total_quiz_marks: totalQuizMarks });
        });
    });
});

// Add question (enhanced with multiple question types)
router.post('/quizzes/:id/questions', isTeacher, (req, res) => {
    const quizId = req.params.id;
    const teacherId = req.session.user.id;
    const {
        question_text,
        question_type = 'multiple_choice',
        correct_answer,
        marks,
        // Multiple choice options
        option_0, option_1, option_2, option_3, option_4, option_5,
        // Matching pairs
        match_left_0, match_right_0, match_left_1, match_right_1, match_left_2, match_right_2,
        // Checkbox options
        option_0: checkbox_option_0, option_1: checkbox_option_1, option_2: checkbox_option_2, option_3: checkbox_option_3,
        correct_options,
        // Fill in the blank
        question_with_blank,
        blank_option_0, blank_option_1, blank_option_2, blank_option_3
    } = req.body;
    
    // Verify quiz belongs to teacher
    db.get('SELECT * FROM quizzes WHERE id = ? AND teacher_id = ?', [quizId, teacherId], (err, quiz) => {
        if (err || !quiz) {
            return res.redirect('/teacher/quizzes');
        }
        
        if (!question_text || !marks) {
            return res.redirect(`/teacher/quizzes/${quizId}/questions`);
        }
        
        let finalCorrectAnswer = correct_answer;
        let options = null;
        
        // Process based on question type
        switch(question_type) {
            case 'multiple_choice':
                // Collect all options
                const mcOptions = [];
                for (let i = 0; i <= 5; i++) {
                    const option = req.body[`option_${i}`];
                    if (option && option.trim()) {
                        mcOptions.push(option.trim());
                    }
                }
                options = JSON.stringify(mcOptions);
                if (!finalCorrectAnswer || !mcOptions[parseInt(finalCorrectAnswer.split('_')[1])]) {
                    return res.redirect(`/teacher/quizzes/${quizId}/questions`);
                }
                break;
                
            case 'true_false':
                // For true/false, correct_answer should be "True" or "False"
                if (finalCorrectAnswer !== 'True' && finalCorrectAnswer !== 'False') {
                    return res.redirect(`/teacher/quizzes/${quizId}/questions`);
                }
                break;
                
            case 'matching':
                // Collect matching pairs
                const matchingPairs = [];
                for (let i = 0; i <= 2; i++) {
                    const left = req.body[`match_left_${i}`];
                    const right = req.body[`match_right_${i}`];
                    if (left && right && left.trim() && right.trim()) {
                        matchingPairs.push({
                            left: left.trim(),
                            right: right.trim()
                        });
                    }
                }
                if (matchingPairs.length === 0) {
                    return res.redirect(`/teacher/quizzes/${quizId}/questions`);
                }
                options = JSON.stringify(matchingPairs);
                finalCorrectAnswer = 'matching';
                break;
                
            case 'checkbox_grid':
                // Collect checkbox options and correct selections
                const cbOptions = [];
                const correctSelections = [];
                for (let i = 0; i <= 3; i++) {
                    const option = req.body[`option_${i}`];
                    if (option && option.trim()) {
                        cbOptions.push(option.trim());
                        // Check if this option is marked as correct
                        if (req.body[`correct_options`] &&
                            (Array.isArray(req.body[`correct_options`]) ?
                             req.body[`correct_options`].includes(`option_${i}`) :
                             req.body[`correct_options`] === `option_${i}`)) {
                            correctSelections.push(i);
                        }
                    }
                }
                if (cbOptions.length === 0 || correctSelections.length === 0) {
                    return res.redirect(`/teacher/quizzes/${quizId}/questions`);
                }
                options = JSON.stringify({
                    options: cbOptions,
                    correct: correctSelections
                });
                finalCorrectAnswer = 'checkbox';
                break;
                
            case 'fill_blank':
                // For fill in the blank, use the question with blank and options
                const fbOptions = [];
                for (let i = 0; i <= 3; i++) {
                    const option = req.body[`blank_option_${i}`];
                    if (option && option.trim()) {
                        fbOptions.push(option.trim());
                    }
                }
                if (!question_with_blank || !question_with_blank.includes('___') || fbOptions.length === 0) {
                    return res.redirect(`/teacher/quizzes/${quizId}/questions`);
                }
                options = JSON.stringify({
                    question: question_with_blank,
                    options: fbOptions
                });
                if (!finalCorrectAnswer || !fbOptions[parseInt(finalCorrectAnswer.split('_')[2])]) {
                    return res.redirect(`/teacher/quizzes/${quizId}/questions`);
                }
                break;
                
            case 'short_answer':
                // For short answer, just use the correct_answer as is
                if (!finalCorrectAnswer || !finalCorrectAnswer.trim()) {
                    return res.redirect(`/teacher/quizzes/${quizId}/questions`);
                }
                break;
        }
        
        db.run(
            'INSERT INTO questions (quiz_id, question_text, question_type, correct_answer, options, marks) VALUES (?, ?, ?, ?, ?, ?)',
            [quizId, question_text, question_type, finalCorrectAnswer, options, marks],
            function(err) {
                if (err) {
                    console.error('Error inserting question:', err);
                    return res.redirect(`/teacher/quizzes/${quizId}/questions`);
                }
                
                res.redirect(`/teacher/quizzes/${quizId}/questions`);
            }
        );
    });
});

// Update question
router.put('/quizzes/:quizId/questions/:questionId', isTeacher, (req, res) => {
    const { quizId, questionId } = req.params;
    const teacherId = req.session.user.id;
    
    // Verify quiz belongs to teacher
    db.get('SELECT * FROM quizzes WHERE id = ? AND teacher_id = ?', [quizId, teacherId], (err, quiz) => {
        if (err || !quiz) {
            return res.json({ success: false, error: 'Quiz not found or access denied' });
        }
        
        const {
            question_text,
            question_type,
            correct_answer,
            options,
            marks
        } = req.body;
        
        if (!question_text || !marks) {
            return res.json({ success: false, error: 'Question text and marks are required' });
        }
        
        // Update the question
        db.run(
            'UPDATE questions SET question_text = ?, question_type = ?, correct_answer = ?, options = ?, marks = ? WHERE id = ? AND quiz_id = ?',
            [question_text, question_type, correct_answer, options, marks, questionId, quizId],
            function(err) {
                if (err) {
                    console.error('Error updating question:', err);
                    return res.json({ success: false, error: 'Failed to update question' });
                }
                
                res.json({ success: true, message: 'Question updated successfully' });
            }
        );
    });
});

// Delete quiz
router.post('/quizzes/:id/delete', isTeacher, (req, res) => {
    const quizId = req.params.id;
    const teacherId = req.session.user.id;
    
    // First delete all questions associated with this quiz
    db.run('DELETE FROM questions WHERE quiz_id = ?', [quizId], (err) => {
        if (err) {
            console.error('Error deleting quiz questions:', err);
            return res.json({ success: false, error: 'Failed to delete quiz questions' });
        }
        
        // Then delete the quiz itself
        db.run('DELETE FROM quizzes WHERE id = ? AND teacher_id = ?', [quizId, teacherId], (err) => {
            if (err) {
                console.error('Error deleting quiz:', err);
                return res.json({ success: false, error: 'Failed to delete quiz' });
            }
            
            res.json({ success: true, message: 'Quiz deleted successfully' });
        });
    });
});

// Delete question
router.post('/quizzes/:quizId/questions/:questionId/delete', isTeacher, (req, res) => {
    const { quizId, questionId } = req.params;
    const teacherId = req.session.user.id;
    
    // Verify quiz belongs to teacher
    db.get('SELECT * FROM quizzes WHERE id = ? AND teacher_id = ?', [quizId, teacherId], (err, quiz) => {
        if (err || !quiz) {
            return res.json({ success: false, error: 'Quiz not found or access denied' });
        }
        
        db.run('DELETE FROM questions WHERE id = ? AND quiz_id = ?', [questionId, quizId], (err) => {
            if (err) {
                console.error('Error deleting question:', err);
                return res.json({ success: false, error: 'Failed to delete question' });
            }
            
            res.json({ success: true, message: 'Question deleted successfully' });
        });
    });
});

// Manage assignments
router.get('/assignments', isTeacher, (req, res) => {
    const teacherId = req.session.user.id;
    
    db.all(`
        SELECT a.*, l.level_name, s.subject_name 
        FROM assignments a 
        JOIN levels l ON a.level_id = l.id 
        JOIN subjects s ON a.subject_id = s.id 
        WHERE a.teacher_id = ? 
        ORDER BY a.created_at DESC
    `, [teacherId], (err, assignments) => {
        if (err) {
            return res.render('teacher/assignments', { error: 'Error loading assignments' });
        }
        
        db.all('SELECT * FROM levels ORDER BY level_name', (err, levels) => {
            if (err) {
                return res.render('teacher/assignments', { assignments: [], levels: [] });
            }
            
            db.all('SELECT * FROM subjects ORDER BY subject_name', (err, subjects) => {
                if (err) {
                    return res.render('teacher/assignments', { assignments, levels, subjects: [] });
                }
                
                res.render('teacher/assignments', { assignments, levels, subjects });
            });
        });
    });
});

// Create assignment
router.post('/assignments', isTeacher, upload.single('file'), (req, res) => {
    const teacherId = req.session.user.id;
    const { level_id, subject_id, title, description, total_marks, deadline } = req.body;
    const file_path = req.file ? req.file.filename : null;
    
    if (!level_id || !subject_id || !title) {
        return res.redirect('/teacher/assignments');
    }
    
    db.run(
        'INSERT INTO assignments (teacher_id, level_id, subject_id, title, description, file_path, total_marks, deadline) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [teacherId, level_id, subject_id, title, description, file_path, total_marks, deadline],
        function(err) {
            if (err) {
                return res.redirect('/teacher/assignments');
            }
            
            res.redirect('/teacher/assignments');
        }
    );
});

// Delete assignment
router.post('/assignments/:id/delete', isTeacher, (req, res) => {
    const assignmentId = req.params.id;
    const teacherId = req.session.user.id;
    
    // Verify assignment belongs to teacher and get file path
    db.get('SELECT * FROM assignments WHERE id = ? AND teacher_id = ?', [assignmentId, teacherId], (err, assignment) => {
        if (err || !assignment) {
            return res.redirect('/teacher/assignments');
        }
        
        // Delete file if exists
        if (assignment.file_path) {
            const fs = require('fs');
            const filePath = path.join(__dirname, '..', 'uploads', assignment.file_path);
            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
            }
        }
        
        db.run('DELETE FROM assignments WHERE id = ? AND teacher_id = ?', [assignmentId, teacherId], (err) => {
            if (err) {
                return res.redirect('/teacher/assignments');
            }
            
            res.redirect('/teacher/assignments');
        });
    });
});

// Manage materials
router.get('/materials', isTeacher, (req, res) => {
    const teacherId = req.session.user.id;
    
    db.all(`
        SELECT m.*, l.level_name, s.subject_name 
        FROM materials m 
        JOIN levels l ON m.level_id = l.id 
        JOIN subjects s ON m.subject_id = s.id 
        WHERE m.teacher_id = ? 
        ORDER BY m.created_at DESC
    `, [teacherId], (err, materials) => {
        if (err) {
            return res.render('teacher/materials', { error: 'Error loading materials' });
        }
        
        db.all('SELECT * FROM levels ORDER BY level_name', (err, levels) => {
            if (err) {
                return res.render('teacher/materials', { materials: [], levels: [] });
            }
            
            db.all('SELECT * FROM subjects ORDER BY subject_name', (err, subjects) => {
                if (err) {
                    return res.render('teacher/materials', { materials, levels, subjects: [] });
                }
                
                res.render('teacher/materials', { materials, levels, subjects });
            });
        });
    });
});

// Create material
router.post('/materials', isTeacher, upload.single('file'), (req, res) => {
    const teacherId = req.session.user.id;
    const { level_id, subject_id, title, content } = req.body;
    const file_path = req.file ? req.file.filename : null;
    
    if (!level_id || !subject_id || !title) {
        return res.redirect('/teacher/materials');
    }
    
    db.run(
        'INSERT INTO materials (teacher_id, level_id, subject_id, title, content, file_path) VALUES (?, ?, ?, ?, ?, ?)',
        [teacherId, level_id, subject_id, title, content, file_path],
        function(err) {
            if (err) {
                return res.redirect('/teacher/materials');
            }
            
            res.redirect('/teacher/materials');
        }
    );
});

// Delete material
router.post('/materials/:id/delete', isTeacher, (req, res) => {
    const materialId = req.params.id;
    const teacherId = req.session.user.id;
    
    // Verify material belongs to teacher and get file path
    db.get('SELECT * FROM materials WHERE id = ? AND teacher_id = ?', [materialId, teacherId], (err, material) => {
        if (err || !material) {
            return res.redirect('/teacher/materials');
        }
        
        // Delete file if exists
        if (material.file_path) {
            const fs = require('fs');
            const filePath = path.join(__dirname, '..', 'uploads', material.file_path);
            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
            }
        }
        
        db.run('DELETE FROM materials WHERE id = ? AND teacher_id = ?', [materialId, teacherId], (err) => {
            if (err) {
                return res.redirect('/teacher/materials');
            }
            
            res.redirect('/teacher/materials');
        });
    });
});

// View quiz results
router.get('/results', isTeacher, (req, res) => {
    const teacherId = req.session.user.id;
    
    db.all(`
        SELECT qa.*, st.name as student_name, qu.quiz_name 
        FROM quiz_attempts qa 
        JOIN students st ON qa.student_id = st.id 
        JOIN quizzes qu ON qa.quiz_id = qu.id 
        WHERE qu.teacher_id = ? 
        ORDER BY qa.completed_at DESC
    `, [teacherId], (err, results) => {
        if (err) {
            return res.render('teacher/results', { error: 'Error loading results' });
        }
        
        db.all('SELECT * FROM quizzes WHERE teacher_id = ? ORDER BY quiz_name', [teacherId], (err, quizzes) => {
            if (err) {
                return res.render('teacher/results', { results: [], quizzes: [] });
            }
            
            res.render('teacher/results', { results, quizzes });
        });
    });
});

// Filter quiz results
router.post('/results/filter', isTeacher, (req, res) => {
    const teacherId = req.session.user.id;
    const { quiz_id } = req.body;
    
    if (!quiz_id) {
        return res.redirect('/teacher/results');
    }
    
    db.all(`
        SELECT qa.*, st.name as student_name, qu.quiz_name 
        FROM quiz_attempts qa 
        JOIN students st ON qa.student_id = st.id 
        JOIN quizzes qu ON qa.quiz_id = qu.id 
        WHERE qu.teacher_id = ? AND qu.id = ?
        ORDER BY qa.completed_at DESC
    `, [teacherId, quiz_id], (err, results) => {
        if (err) {
            return res.render('teacher/results', { error: 'Error loading results' });
        }
        
        db.all('SELECT * FROM quizzes WHERE teacher_id = ? ORDER BY quiz_name', [teacherId], (err, quizzes) => {
            if (err) {
                return res.render('teacher/results', { results: [], quizzes: [] });
            }
            
            res.render('teacher/results', { results, quizzes, selectedQuiz: quiz_id });
        });
    });
});

// Manage subjects with chapters (units)
router.get('/subjects', isTeacher, (req, res) => {
    const teacherId = req.session.user.id;
    
    // Get teacher's registered subjects with their levels
    db.all(`
        SELECT ts.id as ts_id, s.*, l.level_name,
               (SELECT COUNT(*) FROM units WHERE subject_id = s.id) as unit_count
        FROM teacher_subjects ts
        JOIN subjects s ON ts.subject_id = s.id
        JOIN levels l ON ts.level_id = l.id
        WHERE ts.teacher_id = ?
        ORDER BY l.level_name, s.subject_name
    `, [teacherId], (err, subjects) => {
        if (err) {
            return res.render('teacher/subjects', { error: 'Error loading subjects', subjects: [] });
        }
        
        // Get units for each subject
        db.all('SELECT * FROM units ORDER BY unit_number', (err, units) => {
            if (err) {
                return res.render('teacher/subjects', { subjects, units: [] });
            }
            
            // Group units by subject
            const unitsBySubject = {};
            units.forEach(unit => {
                if (!unitsBySubject[unit.subject_id]) {
                    unitsBySubject[unit.subject_id] = [];
                }
                unitsBySubject[unit.subject_id].push(unit);
            });
            
            // Add units to subjects
            subjects.forEach(subject => {
                subject.units = unitsBySubject[subject.id] || [];
            });
            
            // Get teacher's levels for adding new chapters
            db.all(`
                SELECT DISTINCT l.* 
                FROM teacher_subjects ts
                JOIN levels l ON ts.level_id = l.id
                WHERE ts.teacher_id = ?
                ORDER BY l.level_name
            `, [teacherId], (err, levels) => {
                res.render('teacher/subjects', { subjects, unitsBySubject, levels: levels || [] });
            });
        });
    });
});

// Add a new chapter to a subject OR create a new subject with chapters
router.post('/subjects', isTeacher, (req, res) => {
    const teacherId = req.session.user.id;
    const { level_id, subject_id, subject_name, unit_name, unit_names } = req.body;
    
    // Check if we're adding a chapter to an existing subject
    if (subject_id && unit_name) {
        // Get next unit number
        db.get('SELECT MAX(unit_number) as max_num FROM units WHERE subject_id = ?', [subject_id], (err, result) => {
            const nextNumber = result && result.max_num ? result.max_num + 1 : 1;
            
            db.run('INSERT INTO units (subject_id, unit_name, unit_number) VALUES (?, ?, ?)',
                [subject_id, unit_name.trim(), nextNumber], (err) => {
                if (err) {
                    console.error('Error adding chapter:', err);
                    return res.redirect('/teacher/subjects');
                }
                
                res.redirect('/teacher/subjects');
            });
        });
        return;
    }
    
    // Check if we're creating a new subject with chapters
    if (!level_id || (!subject_id && !subject_name)) {
        return res.redirect('/teacher/subjects');
    }
    
    // If subject_name is provided, create a new subject
    if (subject_name) {
        // Check if subject already exists for this level
        db.get('SELECT * FROM subjects WHERE level_id = ? AND subject_name = ?', 
            [level_id, subject_name], (err, existing) => {
            if (err) {
                return res.redirect('/teacher/subjects');
            }
            
            if (existing) {
                // Subject exists, just add the chapter
                const unitToAdd = unit_name || (unit_names && unit_names[0]);
                if (unitToAdd) {
                    db.get('SELECT MAX(unit_number) as max_num FROM units WHERE subject_id = ?', [existing.id], (err, result) => {
                        const nextNumber = result && result.max_num ? result.max_num + 1 : 1;
                        db.run('INSERT INTO units (subject_id, unit_name, unit_number) VALUES (?, ?, ?)',
                            [existing.id, unitToAdd.trim(), nextNumber], (err) => {
                            res.redirect('/teacher/subjects');
                        });
                    });
                } else {
                    res.redirect('/teacher/subjects');
                }
                return;
            }
            
            // Create the subject
            db.run('INSERT INTO subjects (level_id, subject_name) VALUES (?, ?)',
                [level_id, subject_name], function(err) {
                if (err) {
                    return res.redirect('/teacher/subjects');
                }
                
                const subjectId = this.lastID;
                
                // Add chapters if provided
                if (unit_names) {
                    const unitArray = Array.isArray(unit_names) ? unit_names : [unit_names];
                    let unitNumber = 1;
                    
                    unitArray.forEach(uName => {
                        if (uName && uName.trim()) {
                            db.run('INSERT INTO units (subject_id, unit_name, unit_number) VALUES (?, ?, ?)',
                                [subjectId, uName.trim(), unitNumber]);
                            unitNumber++;
                        }
                    });
                }
                
                res.redirect('/teacher/subjects');
            });
        });
    }
});

// View a specific subject with its chapters
router.get('/subjects/:id', isTeacher, (req, res) => {
    const subjectId = req.params.id;
    const teacherId = req.session.user.id;
    
    db.get(`
        SELECT s.*, l.level_name 
        FROM subjects s 
        JOIN levels l ON s.level_id = l.id 
        WHERE s.id = ?
    `, [subjectId], (err, subject) => {
        if (err || !subject) {
            return res.redirect('/teacher/subjects');
        }
        
        db.all('SELECT * FROM units WHERE subject_id = ? ORDER BY unit_number', [subjectId], (err, units) => {
            res.render('teacher/subject-detail', { subject, units: units || [] });
        });
    });
});

// Add a chapter to a subject
router.post('/subjects/:id/units', isTeacher, (req, res) => {
    const subjectId = req.params.id;
    const { unit_name } = req.body;
    
    if (!unit_name || !unit_name.trim()) {
        return res.redirect(`/teacher/subjects/${subjectId}`);
    }
    
    // Get next unit number
    db.get('SELECT MAX(unit_number) as max_num FROM units WHERE subject_id = ?', [subjectId], (err, result) => {
        const nextNumber = result && result.max_num ? result.max_num + 1 : 1;
        
        db.run('INSERT INTO units (subject_id, unit_name, unit_number) VALUES (?, ?, ?)',
            [subjectId, unit_name.trim(), nextNumber], (err) => {
            if (err) {
                return res.redirect(`/teacher/subjects/${subjectId}`);
            }
            
            res.redirect(`/teacher/subjects/${subjectId}`);
        });
    });
});

// Update a chapter
router.post('/units/:id', isTeacher, (req, res) => {
    const unitId = req.params.id;
    const { unit_name } = req.body;
    
    if (!unit_name || !unit_name.trim()) {
        return res.redirect('/teacher/subjects');
    }
    
    db.run('UPDATE units SET unit_name = ? WHERE id = ?', [unit_name.trim(), unitId], (err) => {
        if (err) {
            return res.redirect('/teacher/subjects');
        }
        
        // Get the subject_id to redirect back
        db.get('SELECT subject_id FROM units WHERE id = ?', [unitId], (err, unit) => {
            if (unit) {
                res.redirect(`/teacher/subjects/${unit.subject_id}`);
            } else {
                res.redirect('/teacher/subjects');
            }
        });
    });
});

// Delete a chapter
router.post('/units/:id/delete', isTeacher, (req, res) => {
    const unitId = req.params.id;
    
    // Get the subject_id first
    db.get('SELECT subject_id FROM units WHERE id = ?', [unitId], (err, unit) => {
        if (err || !unit) {
            return res.redirect('/teacher/subjects');
        }
        
        db.run('DELETE FROM units WHERE id = ?', [unitId], (err) => {
            if (err) {
                return res.redirect('/teacher/subjects');
            }
            
            res.redirect(`/teacher/subjects/${unit.subject_id}`);
        });
    });
});

// Teacher logout
router.get('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/teacher/login');
});

module.exports = router;