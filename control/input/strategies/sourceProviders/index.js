
// import { SourceProviderStrategy } from '/lib/bobber/control/input/strategies/sourceProviders/index.js';


class SourceProviderStrategy{


	pageSize = null; // -> Пагинация списка выбора. Сколько вариантов выводить за раз. null - без пагинации

	allPages = null; // -> Всего страниц по результату последнего запроса

	currentPage = 1; // -> Текущая пачка / страница при пагинации

	lastSearchStr = null; // -> Сохраняет поисковую строку последнего запроса


	constructor( config, control ){

		this.config = config;

		this.control = control;

		this.pageSize = config.pageSize ?? null;

	}


    async fetch( searchStr ){

        this.lastSearchStr = searchStr;

		this.currentPage = 1;

		return await this.getList( searchStr );

    }

    async moreFetch(){

        let searchStr = this.lastSearchStr ?? '';

		this.currentPage++;

		return await this.getList( searchStr );

    }


	async getList( searchStr ){ return [] }


	async identifyItem( id ){ // Поиск элемаента по значению или идентификатору

		return null;

	}

	async findExactMatchValue( searchStr ){ // Поиск первого точного совпадения по фильтрам

		let list = await this.getList();

		return list?.[0];

	}

	async hydrateItems( itemIds ){ // Переводит идентификаторы в сущности

		//..

	}


	hasMoreItems(){ // Есть ли ещё не выданные элементы

		if( !this.pageSize || !this.allPages ) return false;

		return this.currentPage < this.allPages;

	}

	clearCache(){} // Вызывается для сбрасывания кеша

}

// entityListByBackendApi -> Источник данных - таблица на своём сервере 

// entityListByFrontendDb -> Источник данных - таблица в локальной базе данных

// entityListByRemoteJson -> Источник данных - статический Json файл по endpoint url

export { SourceProviderStrategy };