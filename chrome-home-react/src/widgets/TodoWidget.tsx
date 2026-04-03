import { type KeyboardEvent, useEffect, useMemo, useState } from 'react'
import { Check, GripVertical, Plus, X } from 'lucide-react'
import { ReactSortable } from 'react-sortablejs'
import type { WidgetBaseRenderProps } from './registry'
import { WidgetConfigLayout, WidgetConfigSection, WidgetConfigToggle } from './WidgetConfigLayout'

type TodoItem = {
  id: number
  text: string
  completed: boolean
}

type TodoWidgetConfig = {
  todos?: TodoItem[]
  showCompleted?: boolean
  showRemainingCount?: boolean
  allowInlineEdit?: boolean
  inputPlaceholder?: string
}

type TodoWidgetProps = {
  config: WidgetBaseRenderProps['config']
  onConfigUpdate: WidgetBaseRenderProps['onConfigUpdate']
}

type TodoWidgetVariantProps = TodoWidgetProps & {
  variant: 'display' | 'config'
}

const DEFAULT_TODOS: TodoItem[] = [
  { id: 1, text: 'Review project updates', completed: false },
  { id: 2, text: 'Prepare for meeting', completed: true },
  { id: 3, text: 'Update documentation', completed: false },
]

const DEFAULT_CONFIG = {
  showCompleted: true,
  showRemainingCount: true,
  allowInlineEdit: true,
  inputPlaceholder: 'Add new task...',
}

function normalizeTodoConfig(
  config: WidgetBaseRenderProps['config']
): Required<Omit<TodoWidgetConfig, 'todos'>> {
  const inputPlaceholder =
    typeof config.inputPlaceholder === 'string' && config.inputPlaceholder.trim().length > 0
      ? config.inputPlaceholder
      : DEFAULT_CONFIG.inputPlaceholder

  return {
    showCompleted: config.showCompleted !== false,
    showRemainingCount: config.showRemainingCount !== false,
    allowInlineEdit: config.allowInlineEdit !== false,
    inputPlaceholder,
  }
}

function TodoWidget({ config, onConfigUpdate, variant }: TodoWidgetVariantProps) {
  const resolved = useMemo(() => normalizeTodoConfig(config), [config])
  const [newTodo, setNewTodo] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editValue, setEditValue] = useState('')

  const todos = useMemo(
    () => (Array.isArray(config.todos) ? config.todos : DEFAULT_TODOS),
    [config.todos]
  )

  useEffect(() => {
    if (!Array.isArray(config.todos)) {
      onConfigUpdate({ ...config, todos: DEFAULT_TODOS })
    }
  }, [config, onConfigUpdate])

  const updateConfig = (partial: Partial<TodoWidgetConfig>): void => {
    onConfigUpdate({
      ...config,
      ...partial,
    })
  }

  const updateTodos = (nextTodos: TodoItem[]): void => {
    updateConfig({ todos: nextTodos })
  }

  const addTodo = (): void => {
    const value = newTodo.trim()
    if (!value) {
      return
    }

    updateTodos([...todos, { id: Date.now(), text: value, completed: false }])
    setNewTodo('')
  }

  const toggleTodo = (id: number): void => {
    updateTodos(
      todos.map((todo) => (todo.id === id ? { ...todo, completed: !todo.completed } : todo))
    )
  }

  const deleteTodo = (id: number): void => {
    updateTodos(todos.filter((todo) => todo.id !== id))
  }

  const clearCompleted = (): void => {
    updateTodos(todos.filter((todo) => !todo.completed))
  }

  const resetTodos = (): void => {
    updateTodos(DEFAULT_TODOS)
  }

  const visibleTodos = useMemo(
    () => (resolved.showCompleted ? todos : todos.filter((todo) => !todo.completed)),
    [resolved.showCompleted, todos]
  )

  const remainingCount = useMemo(() => todos.filter((todo) => !todo.completed).length, [todos])
  const completedCount = useMemo(() => todos.filter((todo) => todo.completed).length, [todos])

  const startEditing = (todo: TodoItem): void => {
    setEditingId(todo.id)
    setEditValue(todo.text)
  }

  const commitEdit = (id: number): void => {
    const nextValue = editValue.trim()
    if (nextValue) {
      updateTodos(todos.map((todo) => (todo.id === id ? { ...todo, text: nextValue } : todo)))
    }
    setEditingId(null)
    setEditValue('')
  }

  const cancelEdit = (): void => {
    setEditingId(null)
    setEditValue('')
  }

  const onEditKeyDown = (event: KeyboardEvent<HTMLInputElement>, id: number): void => {
    if (event.key === 'Enter') {
      commitEdit(id)
      return
    }

    if (event.key === 'Escape') {
      cancelEdit()
    }
  }

  if (variant === 'config') {
    return (
      <WidgetConfigLayout title="Todo List" description="Customize visibility and edit behavior.">
        <WidgetConfigSection title="Display">
          <WidgetConfigToggle
            label="Show remaining count"
            description="Display the open task count above the list."
            checked={resolved.showRemainingCount}
            onChange={(checked) => updateConfig({ showRemainingCount: checked })}
          />
          <WidgetConfigToggle
            label="Show completed tasks"
            description="Hide completed items to reduce visual noise."
            checked={resolved.showCompleted}
            onChange={(checked) => updateConfig({ showCompleted: checked })}
          />
          <WidgetConfigToggle
            label="Enable inline editing"
            description="Double-click a task title to edit it."
            checked={resolved.allowInlineEdit}
            onChange={(checked) => updateConfig({ allowInlineEdit: checked })}
          />
        </WidgetConfigSection>

        <WidgetConfigSection title="Input">
          <label className="config-label" htmlFor="todo-placeholder-input">
            Placeholder text
          </label>
          <input
            id="todo-placeholder-input"
            className="config-input"
            value={resolved.inputPlaceholder}
            onChange={(event) => updateConfig({ inputPlaceholder: event.target.value })}
          />
        </WidgetConfigSection>

        <WidgetConfigSection title="List Actions">
          <button type="button" className="config-button" onClick={clearCompleted}>
            Clear Completed ({completedCount})
          </button>
          <button type="button" className="config-button" onClick={resetTodos}>
            Reset Sample Tasks
          </button>
        </WidgetConfigSection>
      </WidgetConfigLayout>
    )
  }

  return (
    <div className="todo-widget">
      {resolved.showRemainingCount ? (
        <div className="todo-count-only">{remainingCount} remaining</div>
      ) : null}

      <div className="todo-input">
        <input
          type="text"
          placeholder={resolved.inputPlaceholder}
          value={newTodo}
          onChange={(event) => setNewTodo(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              addTodo()
            }
          }}
        />
        <button type="button" onClick={addTodo} className="add-todo-btn" aria-label="Add todo">
          <Plus size={16} />
        </button>
      </div>

      {visibleTodos.length === 0 ? (
        <div className="todo-empty">No visible tasks. Enable completed tasks in settings.</div>
      ) : (
        <ReactSortable
          list={visibleTodos}
          setList={(nextVisible) => {
            if (resolved.showCompleted) {
              updateTodos(nextVisible as TodoItem[])
              return
            }
            const completed = todos.filter((todo) => todo.completed)
            updateTodos([...(nextVisible as TodoItem[]), ...completed])
          }}
          animation={200}
          handle=".todo-drag-handle"
          className="todo-list"
          ghostClass="todo-ghost"
          dragClass="todo-drag"
        >
          {visibleTodos.map((todo) => (
            <div key={todo.id} className={`todo-item ${todo.completed ? 'completed' : ''}`}>
              <div className="todo-drag-handle" title="Drag to reorder">
                <GripVertical size={14} />
              </div>
              <button
                type="button"
                className="todo-check"
                onClick={() => toggleTodo(todo.id)}
                aria-label={todo.completed ? 'Mark todo as incomplete' : 'Mark todo as complete'}
              >
                {todo.completed ? <Check size={16} /> : <div className="todo-checkbox" />}
              </button>
              {editingId === todo.id ? (
                <input
                  className="todo-text-edit"
                  value={editValue}
                  onChange={(event) => setEditValue(event.target.value)}
                  onBlur={() => commitEdit(todo.id)}
                  onKeyDown={(event) => onEditKeyDown(event, todo.id)}
                  autoFocus
                />
              ) : (
                <span
                  className="todo-text"
                  onDoubleClick={resolved.allowInlineEdit ? () => startEditing(todo) : undefined}
                  title={resolved.allowInlineEdit ? 'Double-click to edit' : ''}
                >
                  {todo.text}
                </span>
              )}
              <button
                type="button"
                className="todo-delete"
                onClick={() => deleteTodo(todo.id)}
                aria-label="Delete todo"
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </ReactSortable>
      )}
    </div>
  )
}

export function TodoWidgetDisplay(props: TodoWidgetProps) {
  return <TodoWidget {...props} variant="display" />
}

export function TodoWidgetConfig(props: TodoWidgetProps) {
  return <TodoWidget {...props} variant="config" />
}

export default TodoWidgetDisplay
