import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import {
    format, addMonths, subMonths, startOfMonth, endOfMonth,
    eachDayOfInterval, getDay, isBefore, isToday, startOfDay, parseISO
} from 'date-fns'
import { useAuth } from '../hooks/useAuth'
import { getDayRestriction } from '../hooks/useReservations'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export default function ReserveModal({
    initialDate,
    isReschedule,
    existingReservation,
    reservedDates,
    allReservations = [],
    onClose,
    onSubmit,
    currentDate,
}) {
    const { club } = useAuth()
    const [title, setTitle] = useState(existingReservation?.event_title || '')
    const [startTime, setStartTime] = useState(existingReservation?.start_time?.slice(0, 5) || '09:00')
    const [endTime, setEndTime] = useState(existingReservation?.end_time?.slice(0, 5) || '17:00')
    const [description, setDescription] = useState(existingReservation?.description || '')
    const [selectedDate, setSelectedDate] = useState(initialDate)
    const [pickerMonth, setPickerMonth] = useState(isReschedule ? currentDate : currentDate)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')

    // Online/Offline state
    const [eventMode, setEventMode] = useState(existingReservation?.event_mode || 'offline')
    const [meetLink, setMeetLink] = useState(existingReservation?.meet_link || '')

    const today = startOfDay(new Date())
    const firstDay = startOfMonth(pickerMonth)
    const lastDay = endOfMonth(pickerMonth)
    const days = eachDayOfInterval({ start: firstDay, end: lastDay })
    const startOffset = (getDay(firstDay) + 6) % 7

    const blockedDates = new Set()

    // Check if a date is restricted for the current club's tech_tag
    const isDayRestricted = (dateStr) => {
        const restriction = getDayRestriction(dateStr)
        if (!restriction) return false // Open day
        return club?.tech_tag !== restriction
    }

    const handleSubmit = async (e) => {
        e.preventDefault()
        setError('')
        if (!selectedDate) { setError('Please select a date.'); return }

        if (endTime <= startTime) { setError('End time must be after start time.'); return }

        // Day restriction check
        if (isDayRestricted(selectedDate)) {
            const restriction = getDayRestriction(selectedDate)
            const dayName = format(parseISO(selectedDate), 'EEEE')
            setError(`${dayName}s are reserved for ${restriction} clubs only.`)
            return
        }

        // Meet link validation for online events
        if (eventMode === 'online' && meetLink && !meetLink.match(/^https?:\/\//)) {
            setError('Please enter a valid URL starting with https://')
            return
        }

        // Local overlap check
        const dayReservations = allReservations.filter(r => r.reserved_date === selectedDate)
        const hasOverlap = dayReservations.some(r => {
            if (isReschedule && r.id === existingReservation?.id) return false;
            if (r.clubs?.tech_tag && club?.tech_tag && r.clubs.tech_tag === club.tech_tag) {
                return false;
            }
            return (
                (startTime >= r.start_time && startTime < r.end_time) ||
                (endTime > r.start_time && endTime <= r.end_time) ||
                (startTime <= r.start_time && endTime >= r.end_time)
            );
        });

        if (hasOverlap) {
            setError('Time slot overlaps with an existing reservation on this day.');
            return;
        }

        setLoading(true)
        try {
            await onSubmit({
                date: selectedDate, title, startTime, endTime, description,
                eventMode,
                meetLink: eventMode === 'online' ? meetLink : null,
            })
        } catch (err) {
            setError(err.message || 'Something went wrong.')
            setLoading(false)
        }
    }

    // Day restriction labels for column headers
    const DAY_RESTRICTION_LABELS = {
        'Mon': 'Tech',
        'Tue': 'Non-Tech',
        'Wed': 'Tech',
        'Thu': 'Non-Tech',
        'Fri': null,
        'Sat': null,
        'Sun': null,
    }

    return (
        <motion.div
            className="modal-overlay"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        >
            <motion.div
                className="modal-box"
                style={{ maxWidth: 580 }}
                initial={{ scale: 0.85, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.85, y: 20 }}
                transition={{ type: 'spring', stiffness: 350, damping: 25 }}
            >
                <div className="modal-header">
                    <h2>{isReschedule ? '📆 Reschedule Event' : '📅 Reserve a Day'}</h2>
                    <button className="modal-close" onClick={onClose}>×</button>
                </div>

                {error && <div className="auth-error" style={{ marginBottom: 16 }}>{error}</div>}

                <form onSubmit={handleSubmit}>
                    {/* Date picker mini-calendar */}
                    <div style={{ marginBottom: 20 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                Select Date
                            </span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <button type="button" onClick={() => setPickerMonth(m => subMonths(m, 1))} className="btn btn-ghost btn-sm" style={{ padding: '4px 10px' }}>‹</button>
                                <span style={{ fontSize: '0.82rem', fontWeight: 600, minWidth: 110, textAlign: 'center' }}>{format(pickerMonth, 'MMMM yyyy')}</span>
                                <button type="button" onClick={() => setPickerMonth(m => addMonths(m, 1))} className="btn btn-ghost btn-sm" style={{ padding: '4px 10px' }}>›</button>
                            </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 3 }}>
                            {DAYS.map(d => {
                                const restriction = DAY_RESTRICTION_LABELS[d]
                                const isRestricted = restriction && club?.tech_tag !== restriction
                                return (
                                    <div key={d} style={{
                                        textAlign: 'center', fontSize: '0.65rem', fontWeight: 600,
                                        color: isRestricted ? 'var(--text-subtle)' : 'var(--text-muted)',
                                        padding: '4px 0', textTransform: 'uppercase',
                                        opacity: isRestricted ? 0.5 : 1,
                                    }}>
                                        {d}
                                        {restriction && (
                                            <div style={{
                                                fontSize: '0.5rem',
                                                fontWeight: 700,
                                                color: restriction === 'Tech' ? '#48DBFB' : '#FF9F43',
                                                opacity: isRestricted ? 0.4 : 0.8,
                                                lineHeight: 1,
                                                marginTop: 1,
                                            }}>
                                                {restriction}
                                            </div>
                                        )}
                                    </div>
                                )
                            })}
                            {Array.from({ length: startOffset }).map((_, i) => <div key={`e${i}`} />)}
                            {days.map(day => {
                                const ds = format(day, 'yyyy-MM-dd')
                                const isPast = isBefore(startOfDay(day), today)
                                const isBlocked = blockedDates.has(ds)
                                const isRestricted = isDayRestricted(ds)
                                const isSelected = ds === selectedDate
                                const isOriginal = isReschedule && ds === initialDate
                                const disabled = isPast || isBlocked || isRestricted

                                let bg = 'transparent'; let color = 'var(--text-primary)'; let border = '1.5px solid transparent'
                                let cursor = 'pointer'; let opacity = 1

                                if (disabled) { opacity = 0.3; cursor = 'not-allowed' }
                                if (isSelected && !disabled) { bg = 'var(--brand-blue)'; color = '#fff'; border = '1.5px solid var(--brand-blue)' }
                                else if (isOriginal) { border = '1.5px dashed var(--status-locked)'; color = 'var(--status-locked)' }
                                else if (isToday(day)) { border = '1.5px solid var(--brand-blue)'; color = 'var(--brand-blue)' }

                                // Strikethrough pattern for restricted days
                                if (isRestricted && !isPast) {
                                    bg = 'repeating-linear-gradient(135deg, transparent, transparent 3px, rgba(255,255,255,0.03) 3px, rgba(255,255,255,0.03) 4px)'
                                }

                                return (
                                    <button
                                        key={ds}
                                        type="button"
                                        disabled={disabled}
                                        onClick={() => !disabled && setSelectedDate(ds)}
                                        title={isRestricted ? `${format(day, 'EEEE')}s are ${getDayRestriction(ds)}-only` : undefined}
                                        style={{
                                            background: bg, color, border, cursor, opacity,
                                            borderRadius: 6, padding: '6px 0',
                                            fontSize: '0.78rem', fontWeight: isSelected ? 700 : 400,
                                            transition: 'all 0.12s',
                                        }}
                                    >{format(day, 'd')}</button>
                                )
                            })}
                        </div>
                        {selectedDate && (
                            <div style={{ marginTop: 8, fontSize: '0.78rem', color: 'var(--brand-blue)', fontWeight: 600 }}>
                                Selected: {format(parseISO(selectedDate), 'EEEE, MMMM d, yyyy')}
                            </div>
                        )}
                    </div>

                    {/* Event fields */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                        <div className="field">
                            <label>Event Title *</label>
                            <input
                                type="text"
                                placeholder="e.g. Annual Tech Fest"
                                value={title}
                                onChange={e => setTitle(e.target.value)}
                                required
                            />
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                            <div className="field">
                                <label>Start Time *</label>
                                <input type="time" value={startTime} onChange={e => setStartTime(e.target.value)} required />
                            </div>
                            <div className="field">
                                <label>End Time *</label>
                                <input type="time" value={endTime} onChange={e => setEndTime(e.target.value)} required />
                            </div>
                        </div>

                        <div className="field">
                            <label>Description</label>
                            <textarea
                                placeholder="Briefly describe the event, venue, activities…"
                                value={description}
                                onChange={e => setDescription(e.target.value)}
                                rows={3}
                            />
                        </div>

                        {/* Online / Offline toggle */}
                        <div className="field">
                            <label>Event Mode *</label>
                            <div className="mode-toggle">
                                <button
                                    type="button"
                                    className={`mode-toggle-btn ${eventMode === 'offline' ? 'active' : ''}`}
                                    onClick={() => setEventMode('offline')}
                                >
                                    🏫 Offline
                                </button>
                                <button
                                    type="button"
                                    className={`mode-toggle-btn ${eventMode === 'online' ? 'active' : ''}`}
                                    onClick={() => setEventMode('online')}
                                >
                                    🖥️ Online
                                </button>
                            </div>
                        </div>

                        {/* Google Meet link (shown only for online) */}
                        {eventMode === 'online' && (
                            <motion.div
                                className="field"
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                exit={{ opacity: 0, height: 0 }}
                                transition={{ duration: 0.2 }}
                            >
                                <label>Meeting Link</label>
                                <div style={{ position: 'relative' }}>
                                    <input
                                        type="url"
                                        placeholder="https://meet.google.com/abc-defg-hij"
                                        value={meetLink}
                                        onChange={e => setMeetLink(e.target.value)}
                                        style={{ paddingLeft: 36 }}
                                    />
                                    <span style={{
                                        position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)',
                                        fontSize: '1rem', pointerEvents: 'none',
                                    }}>🔗</span>
                                </div>
                                <span style={{ fontSize: '0.68rem', color: 'var(--text-subtle)', marginTop: 4 }}>
                                    Paste a Google Meet, Zoom, or any meeting link
                                </span>
                            </motion.div>
                        )}
                    </div>

                    <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20 }}>
                        <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
                        <button type="submit" className="btn btn-primary" disabled={loading}>
                            {loading ? 'Saving…' : isReschedule ? '📆 Reschedule Event' : '🔒 Reserve This Day'}
                        </button>
                    </div>
                </form>
            </motion.div>
        </motion.div >
    )
}
