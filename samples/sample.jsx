import React, { useState, useEffect, useMemo } from "react";
import PropTypes from "prop-types";

const API_URL = "https://api.example.com/todos";

/** A filterable todo list. */
export default function TodoList({ title, initialFilter = "all", onSelect }) {
  const [todos, setTodos] = useState([]);
  const [filter, setFilter] = useState(initialFilter);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetch(API_URL)
      .then((response) => response.json())
      .then((data) => !cancelled && setTodos(data))
      .catch(setError);
    return () => {
      cancelled = true;
    };
  }, []);

  const visible = useMemo(
    () => todos.filter((todo) => filter === "all" || todo.status === filter),
    [todos, filter],
  );

  if (error) return <p className="error">Failed: {error.message}</p>;

  return (
    <section className="todo-list" aria-label={title} data-count={visible.length}>
      <h2>{title}</h2>
      <select value={filter} onChange={(e) => setFilter(e.target.value)}>
        {["all", "open", "done"].map((name) => (
          <option key={name} value={name}>{name}</option>
        ))}
      </select>
      <ul style={{ listStyle: "none", padding: 0 }}>
        {visible.map(({ id, text, status }) => (
          <li key={id} className={`todo ${status}`} onClick={() => onSelect?.(id)}>
            {text} {status === "done" && <span>&#10003;</span>}
          </li>
        ))}
      </ul>
      <>
        <button disabled={!visible.length} onClick={() => setTodos([])}>Clear</button>
      </>
    </section>
  );
}

TodoList.propTypes = { title: PropTypes.string.isRequired, onSelect: PropTypes.func };
