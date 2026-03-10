import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { HiOutlinePrinter, HiOutlineCloudArrowUp, HiOutlineMagnifyingGlass, HiOutlineBars3, HiOutlineXMark } from 'react-icons/hi2';

const Navbar = () => {
    const [isOpen, setIsOpen] = useState(false);
    const location = useLocation();

    const navLinks = [
        { path: '/', label: 'Home', icon: <HiOutlinePrinter className="w-5 h-5" /> },
        { path: '/upload', label: 'Print Now', icon: <HiOutlineCloudArrowUp className="w-5 h-5" /> },
        { path: '/track', label: 'Track Order', icon: <HiOutlineMagnifyingGlass className="w-5 h-5" /> },
    ];

    return (
        <nav className="fixed top-0 left-0 right-0 z-50 glass border-b border-white/5">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex items-center justify-between h-16">
                    {/* Logo */}
                    <Link to="/" className="flex items-center gap-3 group">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary-500 to-purple-600 flex items-center justify-center shadow-lg shadow-primary-500/25 group-hover:shadow-primary-500/50 transition-all duration-300">
                            <HiOutlinePrinter className="w-6 h-6 text-white" />
                        </div>
                        <div>
                            <span className="text-lg font-bold font-display gradient-text">SmartPrint</span>
                            <span className="hidden sm:block text-[10px] text-surface-200/50 -mt-1">Online Print Queue</span>
                        </div>
                    </Link>

                    {/* Desktop Nav */}
                    <div className="hidden md:flex items-center gap-1">
                        {navLinks.map((link) => (
                            <Link
                                key={link.path}
                                to={link.path}
                                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all duration-300 ${location.pathname === link.path
                                        ? 'bg-primary-500/20 text-primary-300 shadow-lg shadow-primary-500/10'
                                        : 'text-surface-200/70 hover:text-white hover:bg-white/5'
                                    }`}
                            >
                                {link.icon}
                                {link.label}
                            </Link>
                        ))}
                        <Link
                            to="/admin/login"
                            className="ml-4 px-4 py-2 rounded-xl text-sm font-medium text-surface-200/50 hover:text-white hover:bg-white/5 transition-all duration-300"
                        >
                            Admin
                        </Link>
                    </div>

                    {/* Mobile menu button */}
                    <button
                        className="md:hidden p-2 rounded-xl text-surface-200/70 hover:text-white hover:bg-white/5 transition-all"
                        onClick={() => setIsOpen(!isOpen)}
                    >
                        {isOpen ? <HiOutlineXMark className="w-6 h-6" /> : <HiOutlineBars3 className="w-6 h-6" />}
                    </button>
                </div>
            </div>

            {/* Mobile Nav */}
            {isOpen && (
                <div className="md:hidden glass border-t border-white/5 animate-slide-up">
                    <div className="px-4 py-3 space-y-1">
                        {navLinks.map((link) => (
                            <Link
                                key={link.path}
                                to={link.path}
                                onClick={() => setIsOpen(false)}
                                className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${location.pathname === link.path
                                        ? 'bg-primary-500/20 text-primary-300'
                                        : 'text-surface-200/70 hover:text-white hover:bg-white/5'
                                    }`}
                            >
                                {link.icon}
                                {link.label}
                            </Link>
                        ))}
                        <Link
                            to="/admin/login"
                            onClick={() => setIsOpen(false)}
                            className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-surface-200/50 hover:text-white hover:bg-white/5 transition-all"
                        >
                            Admin Panel
                        </Link>
                    </div>
                </div>
            )}
        </nav>
    );
};

export default Navbar;
