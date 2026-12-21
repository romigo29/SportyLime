import { useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { BrandLogo } from "../../components/BrandLogo/BrandLogo.jsx";
import { useAuth } from "../../features/auth/AuthContext.jsx";
import { useQuery } from "../../features/training/api.js";
import { EquipmentRecognitionProvider } from "../../features/training/EquipmentRecognition.jsx";
import { formatDate, formatMoment, formatNumber, localDate, zoneQuery } from "../../features/training/values.js";
import { Button, Card, PageHeader, ProgressBar, QueryState, Status } from "../../features/training/ui.jsx";
import styles from "./DashboardPage.module.css";

const iconPaths = {
  home: <><path d="m3 11 9-8 9 8" /><path d="M5 10v10h14V10M9 20v-6h6v6" /></>,
  workout: <><path d="M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12" /></>,
  exercise: <><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" /></>,
  goal: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>,
  progress: <><path d="M4 20V10M10 20V4M16 20v-7M22 20V7" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4M17 3v4M3 10h18" /></>,
  history: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></>,
  profile: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  logout: <><path d="M10 17 15 12 10 7M15 12H3" /><path d="M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5" /></>,
  bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
  flame: <path d="M12 22c-4 0-7-3-7-7 0-3 2-5 4-7 0 3 1 4 2 4 3-3 3-6 2-10 4 4 7 8 7 13 0 4-4 7-8 7Z" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 6v6l4 2" /></>,
  plus: <><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></>,
  bolt: <path d="m13 2-8 12h6l-1 8 9-12h-6l1-8Z" />
};

function Icon({ name }) {
  return <svg className="sl-inline-icon" viewBox="0 0 24 24" aria-hidden="true">{iconPaths[name]}</svg>;
}

const navItems = [
  ["home", "Главная", ""], ["workout", "Тренировки", "workouts"], ["exercise", "Упражнения", "exercises"],
  ["goal", "Цели", "goals"], ["progress", "Прогресс", "progress"],
  ["calendar", "Календарь", "calendar"], ["history", "История", "history"]
];

const adminNavItems = [
  ["progress", "Статистика", "admin/stats"],
  ["profile", "Пользователи", "admin/users"],
  ["exercise", "Упражнения", "admin/exercises"],
  ["workout", "Общие программы", "admin/templates"]
];

export function DashboardLayout() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const isAdmin = user.role === "admin";
  const [expanded, setExpanded] = useState({});
  const { pathname } = useLocation();
  const open = expanded.path === pathname ? expanded.menu : null;
  const toggle = (menu) => setExpanded({ path: pathname, menu: open === menu ? null : menu });
  const notifications = useQuery(open === "notifications" ? `/dashboard?${zoneQuery}` : null);
  const active = ({ isActive }) => isActive ? styles.active : "";

  function signOut() {
    logout();
    navigate("/login", { replace: true });
  }

  const initials = `${user.firstName?.[0] ?? "П"}${user.lastName?.[0] ?? ""}`.toUpperCase();

  return (
    <div className={styles.page}>
      <aside className={styles.sidebar}>
        <div className={styles.brand}><BrandLogo /></div>
        <nav aria-label="Основная навигация">
          {(isAdmin ? adminNavItems : navItems).map(([icon, label, path]) => (
            <NavLink className={active} key={label} to={path ? `/dashboard/${path}` : "/dashboard"} end={!path}>
              <Icon name={icon} /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className={styles.accountLinks}>
          {!isAdmin && <NavLink className={active} to="/dashboard/profile"><Icon name="profile" /><span>Профиль</span></NavLink>}
          <button type="button" onClick={signOut}><Icon name="logout" /><span>Выйти</span></button>
        </div>
      </aside>

      <main className={styles.main}>
        <div className={styles.userControls} onKeyDown={(event) => { if (event.key === "Escape") setExpanded({}); }}>
          {!isAdmin && <button className={styles.notification} type="button" aria-label="Уведомления" aria-expanded={open === "notifications"} onClick={() => toggle("notifications")}><Icon name="bell" /></button>}
          <button className={styles.userMenu} type="button" onClick={() => toggle("user")} aria-expanded={open === "user"} aria-label="Меню пользователя">
            <span className={styles.avatar}>{initials}</span><strong>{user.firstName}{user.lastName ? ` ${user.lastName[0]}.` : ""}</strong><span className={styles.chevron}>⌄</span>
          </button>
          {open === "user" && <div className={styles.menu}><span>{user.email}</span>
            {!isAdmin && <Button variant="secondary" to="/dashboard/profile" onClick={() => setExpanded({})}>Профиль</Button>}
            <Button variant="danger" onClick={signOut}>Выйти из аккаунта</Button>
          </div>}
          {open === "notifications" && <div className={styles.menu}>
            <strong>Ближайшее занятие</strong>
            <QueryState query={notifications} />
            {notifications.data && !notifications.loading && (notifications.data.next ?
              <Button variant="secondary" to="/dashboard/calendar">{notifications.data.next.workout.title}</Button> :
              <span>Предстоящих занятий нет</span>)}
          </div>}
        </div>
        <EquipmentRecognitionProvider key={user.id}>
          <Outlet />
        </EquipmentRecognitionProvider>
      </main>
    </div>
  );
}

const week = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
const daysPlural = new Intl.PluralRules("ru");
const dayNames = { one: "день", few: "дня", many: "дней", other: "дней" };
const shortcuts = [
  ["plus", "Создать тренировку", "workouts/new"], ["workout", "Выбрать упражнение", "exercises"],
  ["calendar", "Открыть календарь", "calendar"], ["progress", "Посмотреть прогресс", "progress"]
];

function TrainingWeek({ dates, counts, today }) {
  return <ol className={styles.week} aria-label="Дни недели">
    {dates.map((date, index) => {
      const count = counts[index];
      const dayLabel = `${formatDate(date, { weekday: "long", day: "numeric", month: "long" })}, тренировок: ${count}`;
      return <li key={date}>
        <Link to={`/dashboard/calendar?date=${date}`} className={styles.weekDay} aria-label={dayLabel}
          title={dayLabel} aria-current={date === today ? "date" : undefined} data-completed={count > 0}>
          <span>{week[index]}</span>
          <strong>{Number(date.slice(-2))}</strong>
        </Link>
      </li>;
    })}
  </ol>;
}

export function DashboardPage() {
  const { user } = useAuth();
  const query = useQuery(`/dashboard?${zoneQuery}`);
  const data = query.data;
  const next = data?.next;
  const count = data?.days.reduce((sum, day) => sum + day, 0);
  const goal = data?.activeGoal;
  return <div className="sl-stack">
    <PageHeader title={`Добро пожаловать, ${user.firstName}!`} />
    <QueryState query={query} />
    {data && <>
      <div className={styles.summary}>
        <Card className={`sl-tint sl-stack sl-compact ${styles.next}`}>
          <h2>Следующая тренировка</h2>
          <div className={styles.watermark}><Icon name="workout" /></div>
          {next ? <>
            <h3>{next.workout.title}</h3>
            <div className="sl-row sl-between">
              <span className="sl-row"><Icon name="calendar" />{formatMoment(next.scheduledAt)}</span>
              <span className="sl-row"><Icon name="workout" />{next.workout.workoutExercises.length} упр.</span>
              <Button to={next.session ? `/dashboard/calendar/session/${next.session.id}` : `/dashboard/calendar?workout=${next.id}&date=${localDate(next.scheduledAt)}`}>{next.session ? "Продолжить" : "Начать"}</Button>
            </div>
          </> : <><p className="sl-muted">В календаре пока нет занятий.</p><div><Button to="/dashboard/calendar">Запланировать</Button></div></>}
        </Card>
        <Card className="sl-stack sl-compact">
          <h2 className={styles.orange}><Icon name="calendar" /> Выполнено за неделю</h2>
          <strong className="sl-metric">{count} из {data.weeklyTarget}</strong>
          <ProgressBar value={Math.floor(count / data.weeklyTarget * 100)} label="Тренировок за неделю" orange />
        </Card>
        <Card className="sl-warm sl-stack sl-compact">
          <h2 className={styles.orange}><Icon name="flame" /> Серия тренировок</h2>
          <strong className="sl-metric">{data.streak} {dayNames[daysPlural.select(data.streak)]}</strong>
        </Card>
      </div>
      <div className={styles.details}>
        <Card className="sl-stack">
          <div className="sl-row sl-between"><h2 className={styles.green}><Icon name="goal" /> Активная цель</h2><NavLink className={styles.goalLink} to="/dashboard/goals">Все цели →</NavLink></div>
          {goal ? <>
            <h3>{goal.title}</h3>
            <ProgressBar value={goal.percent} label={goal.title} />
            <div className="sl-row sl-between"><Status>{goal.state === "achieved" ? "Достигнута" : "В работе"}</Status>
              <span>{formatNumber(goal.actual)} из {formatNumber(goal.targetValue)} {goal.unit}</span></div>
          </> : <div><Button to="/dashboard/goals?new=1" variant="secondary">Поставить цель</Button></div>}
        </Card>
        <Card className="sl-stack sl-compact">
          <h2>Тренировки за неделю</h2>
          <TrainingWeek dates={data.weekDates} counts={data.days} today={data.today} />
        </Card>
      </div>
    </>}
    <Card className={styles.shortcuts}>
      <h2 className={styles.green}><Icon name="bolt" /> Быстрые действия</h2>
      {shortcuts.map(([icon, label, path]) => <Button key={path} to={`/dashboard/${path}`} variant="secondary"><Icon name={icon} />{label}</Button>)}
    </Card>
  </div>;
}
