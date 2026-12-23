use std::cell::Cell;
use std::rc::Rc;
use wasm_bindgen::prelude::*;
use web_sys::{Element, HtmlElement, window};

struct Table {
    element: Element,
    natural_width: Cell<f64>,
}

// Measure all unconstrained tables in one layout pass. One cell per column
// suffices: the browser has already sized it using every row in the table.
fn measure(tables: &[Table]) -> Result<(), JsValue> {
    for table in tables {
        table.element.class_list().add_1("measure-columns")?;
    }
    let mut columns = Vec::new();
    for table in tables {
        table
            .natural_width
            .set(table.element.get_bounding_client_rect().width());
        if let Some(row) = table.element.query_selector("tr")? {
            let cells = row.children();
            for cell in (0..cells.length()).filter_map(|i| cells.item(i)) {
                let width = cell.get_bounding_client_rect().width();
                columns.push((cell.unchecked_into::<HtmlElement>(), width));
            }
        }
    }
    for table in tables {
        table.element.class_list().remove_1("measure-columns")?;
    }
    for (cell, width) in columns {
        cell.style()
            .set_property("--column-natural-width", &format!("{width}px"))?;
    }
    Ok(())
}

pub fn init() -> Result<(), JsValue> {
    let Some(win) = window() else { return Ok(()) };
    let Some(doc) = win.document() else {
        return Ok(());
    };
    let nodes = doc.query_selector_all(".post .page_content > .table > table")?;
    if nodes.length() == 0 {
        return Ok(());
    }
    // The article header shares the reading column's width, including mobile gutters.
    let Some(header) = doc.query_selector(".post .page_description")? else {
        return Ok(());
    };
    let tables: Vec<_> = (0..nodes.length())
        .filter_map(|i| nodes.item(i))
        .map(|node| Table {
            element: node.unchecked_into(),
            natural_width: Cell::new(0.0),
        })
        .collect();
    let update = Rc::new(move |remeasure: bool| -> Result<(), JsValue> {
        if remeasure {
            measure(&tables)?;
        }
        let threshold = header.get_bounding_client_rect().width() * 0.6;
        for table in &tables {
            table
                .element
                .class_list()
                .toggle_with_force("fill-text", table.natural_width.get() >= threshold)?;
        }
        Ok(())
    });
    update(true)?;
    let resize = update.clone();
    let on_resize = Closure::<dyn Fn()>::new(move || {
        let _ = resize(false);
    });
    win.add_event_listener_with_callback("resize", on_resize.as_ref().unchecked_ref())?;
    on_resize.forget();
    let on_load = Closure::<dyn Fn()>::new(move || {
        let _ = update(true);
    });
    win.add_event_listener_with_callback("load", on_load.as_ref().unchecked_ref())?;
    doc.fonts()
        .add_event_listener_with_callback("loadingdone", on_load.as_ref().unchecked_ref())?;
    on_load.forget();
    Ok(())
}
