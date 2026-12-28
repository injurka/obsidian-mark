# Один API пользователя для двух независимых модулей

В редакторе схем совместная работа показывает аватар рядом с курсором, а модуль геометрии пишет имя того, кто заблокировал фигуру. Сервер возвращает общий профиль. Если оба потребителя импортируют весь сетевой клиент, изменение его контракта затрагивает две независимые функции.

Схема показывает место сборки приложения в `main.ts`. Сплошные стрелки ведут от создания адаптера к его передаче потребителям. Пунктир показывает совместимость типов при компиляции.


```mermaid
flowchart TD
    classDef app fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px
    classDef domain fill:#e3f2fd,stroke:#1565c0,stroke-width:2px
    classDef infra fill:#fff3e0,stroke:#e65100,stroke-width:2px
    classDef types fill:#f3e5f5,stroke:#7b1fa2,stroke-width:2px,stroke-dasharray: 5 5

    subgraph Layer1 [1. Composition Root - Точка сборки приложения]
        Main(main.ts: Внедрение зависимостей / DI)
    end

    subgraph Layer2 [2. Независимые Доменные Пакеты - Бизнес-логика]
        subgraph PkgCollab [Пакет: collaboration]
            CollabLogic(Логика: Отрисовка курсора)
            CollabPort(Порт: Требует поля ID и Avatar)
            CollabLogic -->|Вызывает прокинутую функцию| CollabPort
        end

        subgraph PkgGeom [Пакет: geometry]
            GeomLogic(Логика: Блокировка фигуры)
            GeomPort(Порт: Требует поля ID и Name)
            GeomLogic -->|Вызывает прокинутую функцию| GeomPort
        end
    end

    subgraph Layer3 [3. Инфраструктура - Работа с сетью]
        subgraph PkgApi [Пакет: api-client]
            Adapter(Адаптер: fetchUser)
            DTO(Возвращаемый DTO: ID, Name, Avatar, Email)
            Adapter -->|Формирует объект| DTO
        end
    end

    Backend((REST Backend))

    Main ==>|1. Создает сетевой Адаптер| Adapter
    Main ==>|2. Прокидывает Адаптер как аргумент| CollabLogic
    Main ==>|2. Прокидывает Адаптер как аргумент| GeomLogic

    Adapter ==>|HTTP Запрос| Backend

    DTO -.->|TypeScript: Совпадение типов при сборке| CollabPort
    DTO -.->|TypeScript: Совпадение типов при сборке| GeomPort

    class Layer1,Main app
    class Layer2,PkgCollab,PkgGeom,CollabLogic,GeomLogic domain
    class Layer3,PkgApi,Adapter infra
    class CollabPort,GeomPort,DTO types
```



## Что проверяет TypeScript

```ts
type Profile = { id: string; name: string; avatar: string; email: string }
type ForCursor = (id: string) => Promise<{ id: string; avatar: string }>
type ForLock = (id: string) => Promise<{ id: string; name: string }>

function connect(fetchUser: (id: string) => Promise<Profile>) {
  const cursor: ForCursor = fetchUser
  const lock: ForLock = fetchUser
  return { cursor, lock }
}
```

Один адаптер удовлетворяет обоим портам благодаря структурной типизации. При изменении имени поля аватара ошибка появится у соответствующего присваивания. Узкий тип сам по себе не удаляет `email` из объекта во время выполнения. Если модулю действительно нельзя передавать дополнительные поля, на границе соберите новый объект из разрешённых значений.

```ts
function forCursor(load: (id: string) => Promise<Profile>): ForCursor {
  return async id => {
    const user = await load(id)
    return { id: user.id, avatar: user.avatar }
  }
}
```

Отдельно решите, где объединять одновременные чтения профиля. Передача одной ссылки на функцию двум потребителям не уменьшает число вызовов. Сборку и замену адаптеров удобно держать в [[Composition Root]].
