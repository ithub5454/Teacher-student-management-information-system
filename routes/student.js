const express = require('express');
const router = express.Router();
const sqlite3 = require('sqlite3').verbose();
const { isStudent } = require('../middleware/auth');

// Database connection
const db = new sqlite3.Database('./tsmis.db');

// Student login page
router.get('/login', (req, res) => {
    if (req.session.userType === 'student') {
        return res.redirect('/student/dashboard');
    }
    res.render('student/login');
});

// Student dashboard
router.get('/dashboard', isStudent, (req, res) => {
    const studentId = req.session.user.id;
    const teacherId = req.session.user.teacher_id;
    
    // Get dashboard statistics
    db.get('SELECT COUNT(*) as count FROM materials WHERE teacher_id = ? AND level_id = ?', 
        [teacherId, req.session.user.level_id], (err, materialCount) => {
        if (err) console.error(err);
        
        db.get('SELECT COUNT(*) as count FROM assignments WHERE teacher_id = ? AND level_id = ?', 
            [teacherId, req.session.user.level_id], (err, assignmentCount) => {
            if (err) console.error(err);
            
            db.get('SELECT COUNT(*) as count FROM quizzes WHERE teacher_id = ? AND level_id = ?', 
                [teacherId, req.session.user.level_id], (err, quizCount) => {
                if (err) console.error(err);
                
                db.get('SELECT COUNT(*) as count FROM quiz_attempts WHERE student_id = ?', 
                    [studentId], (err, completedCount) => {
                    if (err) console.error(err);
                    
                    // Get teacher info
                    db.get('SELECT * FROM teachers WHERE id = ?', [teacherId], (err, teacher) => {
                        if (err) console.error(err);
                        
                        res.render('student/dashboard', {
                            stats: {
                                materials: materialCount ? materialCount.count : 0,
                                assignments: assignmentCount ? assignmentCount.count : 0,
                                quizzes: quizCount ? quizCount.count : 0,
                                completed: completedCount ? completedCount.count : 0
                            },
                            teacher: teacher,
                            student: req.session.user
                        });
                    });
                });
            });
        });
    });
});

// View materials
router.get('/materials', isStudent, (req, res) => {
    const studentId = req.session.user.id;
    const teacherId = req.session.user.teacher_id;
    const levelId = req.session.user.level_id;
    
    db.all(`
        SELECT m.*, s.subject_name 
        FROM materials m 
        JOIN subjects s ON m.subject_id = s.id 
        WHERE m.teacher_id = ? AND m.level_id = ? 
        ORDER BY m.created_at DESC
    `, [teacherId, levelId], (err, materials) => {
        if (err) {
            return res.render('student/materials', { error: 'Error loading materials' });
        }
        
        res.render('student/materials', { materials });
    });
});

// View assignments
router.get('/assignments', isStudent, (req, res) => {
    const studentId = req.session.user.id;
    const teacherId = req.session.user.teacher_id;
    const levelId = req.session.user.level_id;
    
    db.all(`
        SELECT a.*, s.subject_name 
        FROM assignments a 
        JOIN subjects s ON a.subject_id = s.id 
        WHERE a.teacher_id = ? AND a.level_id = ? 
        ORDER BY a.created_at DESC
    `, [teacherId, levelId], (err, assignments) => {
        if (err) {
            return res.render('student/assignments', { error: 'Error loading assignments' });
        }
        
        res.render('student/assignments', { assignments });
    });
});

// View quizzes
router.get('/quizzes', isStudent, (req, res) => {
    const studentId = req.session.user.id;
    const teacherId = req.session.user.teacher_id;
    const levelId = req.session.user.level_id;
    
    db.all(`
        SELECT q.*, s.subject_name,
               (SELECT COUNT(*) FROM quiz_attempts WHERE quiz_id = q.id AND student_id = ?) as attempts
        FROM quizzes q 
        JOIN subjects s ON q.subject_id = s.id 
        WHERE q.teacher_id = ? AND q.level_id = ? 
        ORDER BY q.created_at DESC
    `, [studentId, teacherId, levelId], (err, quizzes) => {
        if (err) {
            return res.render('student/quizzes', { error: 'Error loading quizzes' });
        }
        
        res.render('student/quizzes', { quizzes });
    });
});

// Take quiz
router.get('/quizzes/:id/take', isStudent, (req, res) => {
    const quizId = req.params.id;
    const studentId = req.session.user.id;
    const teacherId = req.session.user.teacher_id;
    const levelId = req.session.user.level_id;
    
    // Check if quiz belongs to student's teacher and level
    db.get(`
        SELECT q.*, s.subject_name 
        FROM quizzes q 
        JOIN subjects s ON q.subject_id = s.id 
        WHERE q.id = ? AND q.teacher_id = ? AND q.level_id = ?
    `, [quizId, teacherId, levelId], (err, quiz) => {
        if (err || !quiz) {
            return res.redirect('/student/quizzes');
        }
        
        // Check if student already took this quiz
        db.get('SELECT * FROM quiz_attempts WHERE quiz_id = ? AND student_id = ?', 
            [quizId, studentId], (err, attempt) => {
            if (err) {
                return res.redirect('/student/quizzes');
            }
            
            if (attempt) {
                return res.render('student/quiz-result', { 
                    quiz, 
                    attempt,
                    alreadyTaken: true 
                });
            }
            
            // Get quiz questions
            db.all('SELECT * FROM questions WHERE quiz_id = ?', [quizId], (err, questions) => {
                if (err) {
                    return res.redirect('/student/quizzes');
                }
                
                res.render('student/take-quiz', { quiz, questions });
            });
        });
    });
});

// Submit quiz
router.post('/quizzes/:id/submit', isStudent, (req, res) => {
    const quizId = req.params.id;
    const studentId = req.session.user.id;
    const teacherId = req.session.user.teacher_id;
    const levelId = req.session.user.level_id;
    
    // Verify quiz belongs to student
    db.get(`
        SELECT q.* 
        FROM quizzes q 
        WHERE q.id = ? AND q.teacher_id = ? AND q.level_id = ?
    `, [quizId, teacherId, levelId], (err, quiz) => {
        if (err || !quiz) {
            return res.redirect('/student/quizzes');
        }
        
        // Check if already submitted
        db.get('SELECT * FROM quiz_attempts WHERE quiz_id = ? AND student_id = ?', 
            [quizId, studentId], (err, attempt) => {
            if (err) {
                return res.redirect('/student/quizzes');
            }
            
            if (attempt) {
                return res.redirect('/student/quizzes');
            }
            
            // Get all questions for this quiz
            db.all('SELECT * FROM questions WHERE quiz_id = ?', [quizId], (err, questions) => {
                if (err || !questions) {
                    return res.redirect('/student/quizzes');
                }
                
                let score = 0;
                let totalMarks = 0;
                const answers = {};
                
                questions.forEach(question => {
                    totalMarks += question.marks;
                    const userAnswer = req.body[`answer_${question.id}`];
                    answers[`question_${question.id}`] = userAnswer || '';
                    
                    if (userAnswer && userAnswer.toLowerCase().trim() === question.correct_answer.toLowerCase().trim()) {
                        score += question.marks;
                    }
                });
                
                // Save quiz attempt
                db.run(`
                    INSERT INTO quiz_attempts (quiz_id, student_id, score, total_marks, answers) 
                    VALUES (?, ?, ?, ?, ?)
                `, [quizId, studentId, score, totalMarks, JSON.stringify(answers)], function(err) {
                    if (err) {
                        return res.redirect('/student/quizzes');
                    }
                    
                    res.redirect(`/student/quizzes/${quizId}/result`);
                });
            });
        });
    });
});

// View quiz result
router.get('/quizzes/:id/result', isStudent, (req, res) => {
    const quizId = req.params.id;
    const studentId = req.session.user.id;
    const teacherId = req.session.user.teacher_id;
    const levelId = req.session.user.level_id;
    
    // Verify quiz belongs to student
    db.get(`
        SELECT q.*, s.subject_name 
        FROM quizzes q 
        JOIN subjects s ON q.subject_id = s.id 
        WHERE q.id = ? AND q.teacher_id = ? AND q.level_id = ?
    `, [quizId, teacherId, levelId], (err, quiz) => {
        if (err || !quiz) {
            return res.redirect('/student/quizzes');
        }
        
        // Get quiz attempt
        db.get(`
            SELECT qa.*, st.name as student_name 
            FROM quiz_attempts qa 
            JOIN students st ON qa.student_id = st.id 
            WHERE qa.quiz_id = ? AND qa.student_id = ?
        `, [quizId, studentId], (err, attempt) => {
            if (err || !attempt) {
                return res.redirect('/student/quizzes');
            }
            
            // Get questions with answers
            db.all('SELECT * FROM questions WHERE quiz_id = ?', [quizId], (err, questions) => {
                if (err) {
                    return res.redirect('/student/quizzes');
                }
                
                const userAnswers = JSON.parse(attempt.answers || '{}');
                
                res.render('student/quiz-result', { 
                    quiz, 
                    attempt, 
                    questions,
                    userAnswers,
                    alreadyTaken: true 
                });
            });
        });
    });
});

// Student logout
router.get('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/student/login');
});

module.exports = router;