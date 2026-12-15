import React, { useState } from 'react'
import {
  ArchiveRestore,
  CircleCheckBig,
  EyeOff,
  Pencil,
  Plus,
  Search,
  UtensilsCrossed,
} from 'lucide-react'
import { arCategories, categories, money, photo } from './shared'
import { MediaLibrary } from './Media'
import './ownerMenu.css'

const tabs = ['Current menu', 'Archived', 'Photo library']
const productCount = (n) => n + (n === 1 ? ' product' : ' products')
// Arabic keyboards often omit the vowel marks used in the menu.
const normalize = (s) =>
  s
    .normalize('NFD')
    .replace(/[\p{M}ـ]/gu, '')
    .trim()
    .toLowerCase()

function ProductRow({ product, edit, update }) {
  const { name, price, unit, mediaIds, archived, hidden } = product
  return (
    <div className="owner-product">
      <img src={photo(product)} alt="" loading="lazy" />
      <div className="menu-product-name">
        <b dir="auto">{name}</b>
        <small>
          <bdi>{unit}</bdi>
          {mediaIds?.length > 1 && ' · ' + mediaIds.length + ' photos'}
        </small>
      </div>
      <b className="menu-price">{money(price)}</b>
      {archived ? (
        <button
          className="menu-restore owner-outline"
          onClick={() => update({ ...product, archived: false })}
        >
          <ArchiveRestore size={16} />
          Restore
        </button>
      ) : (
        <button
          className={'owner-stock' + (hidden ? ' hidden-item' : '')}
          title={hidden ? 'Show in shop' : 'Hide from shop'}
          aria-label={(hidden ? 'Show ' : 'Hide ') + name}
          onClick={() => update({ ...product, hidden: !hidden })}
        >
          <span>
            {hidden ? <EyeOff size={15} /> : <CircleCheckBig size={15} />}
            {hidden ? 'Hidden' : 'Available'}
          </span>
        </button>
      )}
      <button
        className="menu-edit owner-outline"
        onClick={() => edit(product)}
        aria-label={'Edit ' + name}
      >
        <Pencil size={15} />
        Edit
      </button>
    </div>
  )
}

function Products({ products, archived, category, setCategory, edit, save, add }) {
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const query = normalize(search)
  const groups = categories.map((name, index) => {
    const items = products.filter((p) => p.category === name && !!p.archived === archived)
    const matches =
      !query || normalize(name + ' ' + arCategories[index]).includes(query)
        ? items
        : items.filter((p) => normalize([p.name, p.ar].join(' ')).includes(query))
    return { name, items, matches }
  })
  const visible = groups.filter((g) => (!category || category === g.name) && g.matches.length)
  const total = visible.reduce((n, group) => n + group.matches.length, 0)
  const empty = !groups.some((g) => g.items.length)

  async function update(record) {
    if (busy) return
    setBusy(true)
    setFailed(false)
    try {
      await save(record)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  function choose(name) {
    setCategory(name)
    setSearch('')
  }

  if (archived && empty) return <div className="owner-empty">No archived products.</div>
  return (
    <>
      <div className="menu-section-title">
        <h2>Categories</h2>
        {category && (
          <button className="owner-link" onClick={() => choose('')}>
            Show all
          </button>
        )}
      </div>
      <div className="menu-categories" role="group" aria-label="Filter products by category">
        {groups.map(({ name, items }, index) => (
          <button
            key={name}
            aria-label={name}
            aria-pressed={category === name}
            aria-describedby={'menu-count-' + index}
            onClick={() => choose(category === name ? '' : name)}
          >
            {items[0]?.image ? <img src={photo(items[0])} alt="" /> : <UtensilsCrossed size={18} />}
            <span>
              <b>{name}</b>
              <small id={'menu-count-' + index}>{productCount(items.length)}</small>
            </span>
          </button>
        ))}
      </div>
      <div className="menu-section-title menu-product-tools">
        <h2>
          Products <span role="status">{total}</span>
        </h2>
        <label className="owner-search">
          <Search size={17} />
          <input
            type="search"
            placeholder="Search products"
            aria-label="Search products"
            value={search}
            dir="auto"
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>
      {failed && (
        <p className="owner-error" role="alert">
          Could not update the product. Please try again.
        </p>
      )}
      {total ? (
        <fieldset className="owner-table" aria-label="Products" disabled={busy} aria-busy={busy}>
          {visible.map(({ name, matches }) => (
            <section key={name}>
              <div className="menu-group-title">
                <h3>{name}</h3>
                {!archived && (
                  <button className="owner-link" aria-label={'Add to ' + name} onClick={() => add(name)}>
                    <Plus size={16} /> Add
                  </button>
                )}
              </div>
              {matches.map((product) => (
                <ProductRow key={product.id} product={product} edit={edit} update={update} />
              ))}
            </section>
          ))}
        </fieldset>
      ) : (
        <div className="owner-empty">
          <UtensilsCrossed size={28} />
          {query
            ? 'No matching products.'
            : category
              ? 'No products in ' + category + '.'
              : 'No products yet.'}
          {query ? (
            <button className="owner-outline" onClick={() => setSearch('')}>
              Clear search
            </button>
          ) : !archived && category ? (
            <button className="owner-outline" onClick={() => add(category)}>
              Add to {category}
            </button>
          ) : null}
        </div>
      )}
    </>
  )
}

export default function OwnerMenu({
  products,
  edit,
  save,
  add,
  media,
  upload,
  remove,
  category,
  setCategory,
  tab,
  setTab,
  mediaInput,
}) {
  return (
    <div className="owner-catalog">
      <div className="owner-tabs">
        {tabs.map((name) => (
          <button
            key={name}
            aria-pressed={tab === name}
            onClick={() => {
              setCategory('')
              setTab(name)
            }}
          >
            {name}
          </button>
        ))}
      </div>
      {tab === 'Photo library' ? (
        <MediaLibrary media={media} upload={upload} remove={remove} inputRef={mediaInput} />
      ) : (
        <Products
          key={tab}
          products={products}
          archived={tab === 'Archived'}
          category={category}
          setCategory={setCategory}
          edit={edit}
          save={save}
          add={add}
        />
      )}
    </div>
  )
}
