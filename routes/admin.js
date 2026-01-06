const express = require('express');
const router = express.Router();
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const { isAdmin } = require('../middleware/auth');

// Database connection
const db = new sqlite3.Database('./tsmis.db');

// Admin login page
router.get('/login', (req, res) => {
    if (req.session.userType === 'admin') {
        return res.redirect('/admin/dashboard');
    }
    res.render('admin/login');
});

// Admin login process
router.post('/login', (req, res) => {
    const { username, password } = req.body;
    
    if (!username || !password) {
        return res.render('admin/login', { error: 'Username and password are required' });
    }
    
    db.get('SELECT * FROM admins WHERE username = ?', [username], (err, admin) => {
        if (err) {
            return res.render('admin/login', { error: 'Database error' });
        }
        
        if (!admin) {
            return res.render('admin/login', { error: 'Invalid username or password' });
        }
        
        const validPassword = bcrypt.compareSync(password, admin.password);
        
        if (!validPassword) {
            return res.render('admin/login', { error: 'Invalid username or password' });
        }
        
        req.session.user = admin;
        req.session.userType = 'admin';
        res.redirect('/admin/dashboard');
    });
});

// Admin dashboard
router.get('/dashboard', isAdmin, (req, res) => {
    // Get dashboard statistics
    db.get('SELECT COUNT(*) as count FROM teachers', (err, teacherCount) => {
        if (err) console.error(err);
        
        db.get('SELECT COUNT(*) as count FROM students', (err, studentCount) => {
            if (err) console.error(err);
            
            db.get('SELECT COUNT(*) as count FROM subjects', (err, subjectCount) => {
                if (err) console.error(err);
                
                db.get('SELECT COUNT(*) as count FROM levels', (err, levelCount) => {
                    if (err) console.error(err);
                    
                    db.get('SELECT COUNT(*) as count FROM teachers WHERE approved = 0', (err, pendingTeachers) => {
                        if (err) console.error(err);
                        
                        res.render('admin/dashboard', {
                            stats: {
                                teachers: teacherCount ? teacherCount.count : 0,
                                students: studentCount ? studentCount.count : 0,
                                subjects: subjectCount ? subjectCount.count : 0,
                                levels: levelCount ? levelCount.count : 0,
                                pendingTeachers: pendingTeachers ? pendingTeachers.count : 0
                            }
                        });
                    });
                });
            });
        });
    });
});

// Manage levels
router.get('/levels', isAdmin, (req, res) => {
    db.all('SELECT * FROM levels ORDER BY level_name', (err, levels) => {
        if (err) {
            return res.render('admin/levels', { error: 'Error loading levels' });
        }
        
        res.render('admin/levels', { levels });
    });
});

// Add level
router.post('/levels', isAdmin, (req, res) => {
    const { level_name } = req.body;
    
    if (!level_name) {
        return res.redirect('/admin/levels');
    }
    
    db.run('INSERT INTO levels (level_name) VALUES (?)', [level_name], (err) => {
        if (err) {
            return res.redirect('/admin/levels');
        }
        
        res.redirect('/admin/levels');
    });
});

// Delete level
router.post('/levels/:id/delete', isAdmin, (req, res) => {
    const levelId = req.params.id;
    
    // Check if level has related records
    db.get('SELECT COUNT(*) as count FROM subjects WHERE level_id = ?', [levelId], (err, result) => {
        if (err) {
            return res.redirect('/admin/levels');
        }
        
        if (result.count > 0) {
            return res.redirect('/admin/levels');
        }
        
        db.run('DELETE FROM levels WHERE id = ?', [levelId], (err) => {
            if (err) {
                return res.redirect('/admin/levels');
            }
            
            res.redirect('/admin/levels');
        });
    });
});

// Manage subjects
router.get('/subjects', isAdmin, (req, res) => {
    db.all(`
        SELECT s.*, l.level_name 
        FROM subjects s 
        JOIN levels l ON s.level_id = l.id 
        ORDER BY l.level_name, s.subject_name
    `, (err, subjects) => {
        if (err) {
            return res.render('admin/subjects', { error: 'Error loading subjects' });
        }
        
        db.all('SELECT * FROM levels ORDER BY level_name', (err, levels) => {
            if (err) {
                return res.render('admin/subjects', { subjects: [], levels: [] });
            }
            
            res.render('admin/subjects', { subjects, levels });
        });
    });
});

// Add subject
router.post('/subjects', isAdmin, (req, res) => {
    const { level_id, subject_name } = req.body;
    
    if (!level_id || !subject_name) {
        return res.redirect('/admin/subjects');
    }
    
    db.run('INSERT INTO subjects (level_id, subject_name) VALUES (?, ?)', [level_id, subject_name], (err) => {
        if (err) {
            return res.redirect('/admin/subjects');
        }
        
        res.redirect('/admin/subjects');
    });
});

// Delete subject
router.post('/subjects/:id/delete', isAdmin, (req, res) => {
    const subjectId = req.params.id;
    
    db.run('DELETE FROM subjects WHERE id = ?', [subjectId], (err) => {
        if (err) {
            return res.redirect('/admin/subjects');
        }
        
        res.redirect('/admin/subjects');
    });
});

// Manage teachers (updated for multiple subjects and levels)
router.get('/teachers', isAdmin, (req, res) => {
    db.all(`
        SELECT t.*,
               GROUP_CONCAT(DISTINCT s.subject_name) as subjects,
               GROUP_CONCAT(DISTINCT l.level_name) as levels
        FROM teachers t
        LEFT JOIN teacher_subjects ts ON t.id = ts.teacher_id
        LEFT JOIN subjects s ON ts.subject_id = s.id
        LEFT JOIN levels l ON ts.level_id = l.id
        GROUP BY t.id
        ORDER BY t.created_at DESC
    `, (err, teachers) => {
        if (err) {
            return res.render('admin/teachers', { error: 'Error loading teachers' });
        }
        
        res.render('admin/teachers', { teachers });
    });
});

// Approve teacher
router.post('/teachers/:id/approve', isAdmin, (req, res) => {
    const teacherId = req.params.id;
    
    db.run('UPDATE teachers SET approved = 1 WHERE id = ?', [teacherId], (err) => {
        if (err) {
            return res.redirect('/admin/teachers');
        }
        
        res.redirect('/admin/teachers');
    });
});

// Delete teacher (updated to handle multiple subjects)
router.post('/teachers/:id/delete', isAdmin, (req, res) => {
    const teacherId = req.params.id;
    
    // First delete from teacher_subjects table, then from teachers table
    db.run('DELETE FROM teacher_subjects WHERE teacher_id = ?', [teacherId], (err) => {
        if (err) {
            return res.redirect('/admin/teachers');
        }
        
        db.run('DELETE FROM teachers WHERE id = ?', [teacherId], (err) => {
            if (err) {
                return res.redirect('/admin/teachers');
            }
            
            res.redirect('/admin/teachers');
        });
    });
});

// Manage students
router.get('/students', isAdmin, (req, res) => {
    db.all(`
        SELECT s.*, l.level_name, t.name as teacher_name 
        FROM students s 
        LEFT JOIN levels l ON s.level_id = l.id 
        LEFT JOIN teachers t ON s.teacher_id = t.id 
        ORDER BY s.created_at DESC
    `, (err, students) => {
        if (err) {
            return res.render('admin/students', { error: 'Error loading students' });
        }
        
        res.render('admin/students', { students });
    });
});

// Delete student
router.post('/students/:id/delete', isAdmin, (req, res) => {
    const studentId = req.params.id;
    
    db.run('DELETE FROM students WHERE id = ?', [studentId], (err) => {
        if (err) {
            return res.redirect('/admin/students');
        }
        
        res.redirect('/admin/students');
    });
});

// Admin logout
router.get('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/admin/login');
});

module.exports = router;