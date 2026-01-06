// Authentication middleware
const isAuthenticated = (req, res, next) => {
    if (req.session.user) {
        next();
    } else {
        res.redirect('/login');
    }
};

// Admin authentication middleware
const isAdmin = (req, res, next) => {
    if (req.session.userType === 'admin') {
        next();
    } else {
        res.redirect('/admin/login');
    }
};

// Teacher authentication middleware
const isTeacher = (req, res, next) => {
    if (req.session.userType === 'teacher') {
        next();
    } else {
        res.redirect('/teacher/login');
    }
};

// Student authentication middleware
const isStudent = (req, res, next) => {
    if (req.session.userType === 'student') {
        next();
    } else {
        res.redirect('/student/login');
    }
};

// Prevent authenticated users from accessing login pages
const preventAuth = (req, res, next) => {
    if (!req.session.user) {
        next();
    } else {
        switch(req.session.userType) {
            case 'admin':
                res.redirect('/admin/dashboard');
                break;
            case 'teacher':
                res.redirect('/teacher/dashboard');
                break;
            case 'student':
                res.redirect('/student/dashboard');
                break;
            default:
                res.redirect('/');
        }
    }
};

module.exports = {
    isAuthenticated,
    isAdmin,
    isTeacher,
    isStudent,
    preventAuth
};