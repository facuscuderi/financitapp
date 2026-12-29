// Generado desde Supabase (proyecto financitapp). No editar a mano: se regenera con
// `generate_typescript_types` cuando cambia una migración de `supabase/migrations/`.
//
// Ojo con la plata: las columnas `numeric` (montos, cantidades, tasas) figuran como `number`, pero
// se leen como texto (`select=monto::text`) y se escriben como string, para no pasar por float.
// Después van al motor con `money(valor, moneda)` o `cantidad(valor)` de `src/domain`.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      aceptaciones: {
        Row: {
          acepta: boolean;
          owner_id: string;
          respondida_at: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          acepta: boolean;
          owner_id?: string;
          respondida_at?: string;
          version: number;
        };
        Update: {
          acepta?: boolean;
          owner_id?: string;
          respondida_at?: string;
          version?: number;
        };
        Relationships: [];
      };
      actividad_de_grupo: {
        Row: {
          antes: Json | null;
          created_at: string;
          despues: Json | null;
          gasto_id: string | null;
          grupo_id: string;
          id: string;
          miembro_id: string;
          pago_id: string | null;
          que: string;
        };
        ComputedFields: never;
        Insert: {
          antes?: Json | null;
          created_at?: string;
          despues?: Json | null;
          gasto_id?: string | null;
          grupo_id: string;
          id?: string;
          miembro_id: string;
          pago_id?: string | null;
          que: string;
        };
        Update: {
          antes?: Json | null;
          created_at?: string;
          despues?: Json | null;
          gasto_id?: string | null;
          grupo_id?: string;
          id?: string;
          miembro_id?: string;
          pago_id?: string | null;
          que?: string;
        };
        Relationships: [
          {
            foreignKeyName: "actividad_de_grupo_grupo_id_fkey";
            columns: ["grupo_id"];
            isOneToOne: false;
            referencedRelation: "grupos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "actividad_de_grupo_grupo_id_gasto_id_fkey";
            columns: ["grupo_id", "gasto_id"];
            isOneToOne: false;
            referencedRelation: "gastos_de_grupo";
            referencedColumns: ["grupo_id", "id"];
          },
          {
            foreignKeyName: "actividad_de_grupo_grupo_id_miembro_id_fkey";
            columns: ["grupo_id", "miembro_id"];
            isOneToOne: false;
            referencedRelation: "miembros";
            referencedColumns: ["grupo_id", "id"];
          },
          {
            foreignKeyName: "actividad_de_grupo_grupo_id_pago_id_fkey";
            columns: ["grupo_id", "pago_id"];
            isOneToOne: false;
            referencedRelation: "pagos_de_grupo";
            referencedColumns: ["grupo_id", "id"];
          },
        ];
      };
      activos: {
        Row: {
          clase: string;
          created_at: string;
          id: string;
          ids_proveedor: NonNullable<Json>;
          logo_url: string | null;
          moneda: string;
          nombre: string;
          ticker: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          clase: string;
          created_at?: string;
          id?: string;
          ids_proveedor?: NonNullable<Json>;
          logo_url?: string | null;
          moneda: string;
          nombre: string;
          ticker: string;
          updated_at?: string;
        };
        Update: {
          clase?: string;
          created_at?: string;
          id?: string;
          ids_proveedor?: NonNullable<Json>;
          logo_url?: string | null;
          moneda?: string;
          nombre?: string;
          ticker?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "activos_moneda_fkey";
            columns: ["moneda"];
            isOneToOne: false;
            referencedRelation: "monedas";
            referencedColumns: ["codigo"];
          },
        ];
      };
      admin_accesos: {
        Row: {
          abierto_at: string;
          admin_id: string | null;
          id: string;
          owner_id: string;
        };
        ComputedFields: never;
        Insert: {
          abierto_at?: string;
          admin_id?: string | null;
          id?: string;
          owner_id: string;
        };
        Update: {
          abierto_at?: string;
          admin_id?: string | null;
          id?: string;
          owner_id?: string;
        };
        Relationships: [];
      };
      admins: {
        Row: {
          created_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      avisos_del_banco: {
        Row: {
          a_mano: boolean;
          fecha: string | null;
          id: string;
          llego_at: string;
          moneda: string | null;
          monto: number | null;
          nombre: string | null;
          owner_id: string;
          resultado: string;
        };
        ComputedFields: never;
        Insert: {
          a_mano?: boolean;
          fecha?: string | null;
          id?: string;
          llego_at?: string;
          moneda?: string | null;
          monto?: number | null;
          nombre?: string | null;
          owner_id: string;
          resultado: string;
        };
        Update: {
          a_mano?: boolean;
          fecha?: string | null;
          id?: string;
          llego_at?: string;
          moneda?: string | null;
          monto?: number | null;
          nombre?: string | null;
          owner_id?: string;
          resultado?: string;
        };
        Relationships: [
          {
            foreignKeyName: "avisos_del_banco_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "buzones";
            referencedColumns: ["owner_id"];
          },
        ];
      };
      avisos_pendientes: {
        Row: {
          actividad_id: string;
          created_at: string;
          grupo_id: string;
          miembro_id: string;
          orden: number;
          tomado_at: string | null;
          tomado_por: string | null;
        };
        ComputedFields: never;
        Insert: {
          actividad_id: string;
          created_at?: string;
          grupo_id: string;
          miembro_id: string;
          orden?: number;
          tomado_at?: string | null;
          tomado_por?: string | null;
        };
        Update: {
          actividad_id?: string;
          created_at?: string;
          grupo_id?: string;
          miembro_id?: string;
          orden?: number;
          tomado_at?: string | null;
          tomado_por?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "avisos_pendientes_actividad_id_fkey";
            columns: ["actividad_id"];
            isOneToOne: true;
            referencedRelation: "actividad_de_grupo";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "avisos_pendientes_grupo_id_fkey";
            columns: ["grupo_id"];
            isOneToOne: false;
            referencedRelation: "grupos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "avisos_pendientes_miembro_id_fkey";
            columns: ["miembro_id"];
            isOneToOne: false;
            referencedRelation: "miembros";
            referencedColumns: ["id"];
          },
        ];
      };
      buzones: {
        Row: {
          clave: string;
          created_at: string;
          owner_id: string;
          sin_leer_at: string | null;
          ultimo_at: string | null;
          updated_at: string;
          verificacion_at: string | null;
          verificacion_codigo: string | null;
          verificacion_de: string | null;
          verificacion_link: string | null;
        };
        ComputedFields: never;
        Insert: {
          clave?: string;
          created_at?: string;
          owner_id?: string;
          sin_leer_at?: string | null;
          ultimo_at?: string | null;
          updated_at?: string;
          verificacion_at?: string | null;
          verificacion_codigo?: string | null;
          verificacion_de?: string | null;
          verificacion_link?: string | null;
        };
        Update: {
          clave?: string;
          created_at?: string;
          owner_id?: string;
          sin_leer_at?: string | null;
          ultimo_at?: string | null;
          updated_at?: string;
          verificacion_at?: string | null;
          verificacion_codigo?: string | null;
          verificacion_de?: string | null;
          verificacion_link?: string | null;
        };
        Relationships: [];
      };
      cierres_de_tarjeta: {
        Row: {
          cierre: string;
          created_at: string;
          medio_id: string;
          mes: string;
          owner_id: string;
          updated_at: string;
          vencimiento: string | null;
        };
        ComputedFields: never;
        Insert: {
          cierre: string;
          created_at?: string;
          medio_id: string;
          mes: string;
          owner_id?: string;
          updated_at?: string;
          vencimiento?: string | null;
        };
        Update: {
          cierre?: string;
          created_at?: string;
          medio_id?: string;
          mes?: string;
          owner_id?: string;
          updated_at?: string;
          vencimiento?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "cierres_de_tarjeta_medio_id_fkey";
            columns: ["owner_id", "medio_id"];
            isOneToOne: false;
            referencedRelation: "medios_de_pago";
            referencedColumns: ["owner_id", "id"];
          },
        ];
      };
      clientes: {
        Row: {
          borrado_at: string | null;
          created_at: string;
          id: string;
          nombre: string;
          origen: string;
          origen_ref: string | null;
          owner_id: string;
          pais: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          borrado_at?: string | null;
          created_at?: string;
          id?: string;
          nombre: string;
          origen?: string;
          origen_ref?: string | null;
          owner_id?: string;
          pais?: string | null;
          updated_at?: string;
        };
        Update: {
          borrado_at?: string | null;
          created_at?: string;
          id?: string;
          nombre?: string;
          origen?: string;
          origen_ref?: string | null;
          owner_id?: string;
          pais?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      contratos: {
        Row: {
          ajuste_cada: number | null;
          created_at: string;
          desde: string;
          fijo_id: string;
          id: string;
          indice: string;
          meses: number;
          owner_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          ajuste_cada?: number | null;
          created_at?: string;
          desde: string;
          fijo_id: string;
          id?: string;
          indice?: string;
          meses: number;
          owner_id?: string;
          updated_at?: string;
        };
        Update: {
          ajuste_cada?: number | null;
          created_at?: string;
          desde?: string;
          fijo_id?: string;
          id?: string;
          indice?: string;
          meses?: number;
          owner_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contratos_fijo_id_fkey";
            columns: ["owner_id", "fijo_id"];
            isOneToOne: false;
            referencedRelation: "fijos";
            referencedColumns: ["owner_id", "id"];
          },
        ];
      };
      cotizaciones: {
        Row: {
          a: string;
          actualizada_at: string;
          de: string;
          fecha: string;
          fuente: string;
          tasa: number;
          tipo: string;
        };
        ComputedFields: never;
        Insert: {
          a: string;
          actualizada_at?: string;
          de: string;
          fecha: string;
          fuente: string;
          tasa: number;
          tipo: string;
        };
        Update: {
          a?: string;
          actualizada_at?: string;
          de?: string;
          fecha?: string;
          fuente?: string;
          tasa?: number;
          tipo?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cotizaciones_a_fkey";
            columns: ["a"];
            isOneToOne: false;
            referencedRelation: "monedas";
            referencedColumns: ["codigo"];
          },
          {
            foreignKeyName: "cotizaciones_de_fkey";
            columns: ["de"];
            isOneToOne: false;
            referencedRelation: "monedas";
            referencedColumns: ["codigo"];
          },
        ];
      };
      cuentas: {
        Row: {
          borrada_at: string | null;
          created_at: string;
          id: string;
          moneda: string;
          nombre: string;
          orden: number;
          owner_id: string;
          tipo: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          borrada_at?: string | null;
          created_at?: string;
          id?: string;
          moneda?: string;
          nombre: string;
          orden?: number;
          owner_id?: string;
          tipo: string;
          updated_at?: string;
        };
        Update: {
          borrada_at?: string | null;
          created_at?: string;
          id?: string;
          moneda?: string;
          nombre?: string;
          orden?: number;
          owner_id?: string;
          tipo?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cuentas_moneda_fkey";
            columns: ["moneda"];
            isOneToOne: false;
            referencedRelation: "monedas";
            referencedColumns: ["codigo"];
          },
        ];
      };
      dispositivos: {
        Row: {
          auth: string;
          created_at: string;
          endpoint: string;
          id: string;
          nombre: string;
          owner_id: string;
          p256dh: string;
          ultimo_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          auth: string;
          created_at?: string;
          endpoint: string;
          id?: string;
          nombre: string;
          owner_id: string;
          p256dh: string;
          ultimo_at?: string | null;
        };
        Update: {
          auth?: string;
          created_at?: string;
          endpoint?: string;
          id?: string;
          nombre?: string;
          owner_id?: string;
          p256dh?: string;
          ultimo_at?: string | null;
        };
        Relationships: [];
      };
      facturas: {
        Row: {
          cliente_id: string;
          created_at: string;
          cuit: string | null;
          descripcion: string | null;
          fecha: string;
          fecha_cobro: string | null;
          id: string;
          impuestos: number;
          medio_id: string | null;
          moneda: string;
          monto: number;
          nota: string | null;
          numero: number;
          origen: string;
          origen_ref: string | null;
          owner_id: string;
          razon_social: string | null;
          tipo: string;
          tipo_cambio: number | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          cliente_id: string;
          created_at?: string;
          cuit?: string | null;
          descripcion?: string | null;
          fecha: string;
          fecha_cobro?: string | null;
          id?: string;
          impuestos?: number;
          medio_id?: string | null;
          moneda: string;
          monto: number;
          nota?: string | null;
          numero: number;
          origen?: string;
          origen_ref?: string | null;
          owner_id?: string;
          razon_social?: string | null;
          tipo: string;
          tipo_cambio?: number | null;
          updated_at?: string;
        };
        Update: {
          cliente_id?: string;
          created_at?: string;
          cuit?: string | null;
          descripcion?: string | null;
          fecha?: string;
          fecha_cobro?: string | null;
          id?: string;
          impuestos?: number;
          medio_id?: string | null;
          moneda?: string;
          monto?: number;
          nota?: string | null;
          numero?: number;
          origen?: string;
          origen_ref?: string | null;
          owner_id?: string;
          razon_social?: string | null;
          tipo?: string;
          tipo_cambio?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "facturas_cliente_id_fkey";
            columns: ["owner_id", "cliente_id"];
            isOneToOne: false;
            referencedRelation: "clientes";
            referencedColumns: ["owner_id", "id"];
          },
          {
            foreignKeyName: "facturas_medio_id_fkey";
            columns: ["owner_id", "medio_id"];
            isOneToOne: false;
            referencedRelation: "medios_de_pago";
            referencedColumns: ["owner_id", "id"];
          },
          {
            foreignKeyName: "facturas_moneda_fkey";
            columns: ["moneda"];
            isOneToOne: false;
            referencedRelation: "monedas";
            referencedColumns: ["codigo"];
          },
        ];
      };
      fichas_de_miembros: {
        Row: {
          miembro_id: string;
          owner_id: string;
          persona_id: string;
        };
        ComputedFields: never;
        Insert: {
          miembro_id: string;
          owner_id?: string;
          persona_id: string;
        };
        Update: {
          miembro_id?: string;
          owner_id?: string;
          persona_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "fichas_de_miembros_miembro_id_fkey";
            columns: ["miembro_id"];
            isOneToOne: false;
            referencedRelation: "miembros";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "fichas_de_miembros_owner_id_persona_id_fkey";
            columns: ["owner_id", "persona_id"];
            isOneToOne: false;
            referencedRelation: "personas";
            referencedColumns: ["owner_id", "id"];
          },
        ];
      };
      fijo_montos: {
        Row: {
          created_at: string;
          fijo_id: string;
          id: string;
          mes: string;
          monto: number;
          owner_id: string;
          solo_ese_mes: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          fijo_id: string;
          id?: string;
          mes: string;
          monto: number;
          owner_id?: string;
          solo_ese_mes?: boolean;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          fijo_id?: string;
          id?: string;
          mes?: string;
          monto?: number;
          owner_id?: string;
          solo_ese_mes?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "fijo_montos_fijo_id_fkey";
            columns: ["owner_id", "fijo_id"];
            isOneToOne: false;
            referencedRelation: "fijos";
            referencedColumns: ["owner_id", "id"];
          },
        ];
      };
      fijos: {
        Row: {
          canal: string | null;
          created_at: string;
          descripcion: string;
          desde: string;
          dia_pago: number | null;
          grupo: string | null;
          hasta: string | null;
          id: string;
          medio_id: string | null;
          meses: number[] | null;
          moneda: string;
          orden: number;
          origen: string;
          origen_ref: string | null;
          owner_id: string;
          pagado_por: string | null;
          reparto: string;
          reparto_con: string[];
          suma_pagos: boolean;
          tipo: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          canal?: string | null;
          created_at?: string;
          descripcion: string;
          desde: string;
          dia_pago?: number | null;
          grupo?: string | null;
          hasta?: string | null;
          id?: string;
          medio_id?: string | null;
          meses?: number[] | null;
          moneda?: string;
          orden?: number;
          origen?: string;
          origen_ref?: string | null;
          owner_id?: string;
          pagado_por?: string | null;
          reparto?: string;
          reparto_con?: string[];
          suma_pagos?: boolean;
          tipo?: string;
          updated_at?: string;
        };
        Update: {
          canal?: string | null;
          created_at?: string;
          descripcion?: string;
          desde?: string;
          dia_pago?: number | null;
          grupo?: string | null;
          hasta?: string | null;
          id?: string;
          medio_id?: string | null;
          meses?: number[] | null;
          moneda?: string;
          orden?: number;
          origen?: string;
          origen_ref?: string | null;
          owner_id?: string;
          pagado_por?: string | null;
          reparto?: string;
          reparto_con?: string[];
          suma_pagos?: boolean;
          tipo?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "fijos_medio_id_fkey";
            columns: ["owner_id", "medio_id"];
            isOneToOne: false;
            referencedRelation: "medios_de_pago";
            referencedColumns: ["owner_id", "id"];
          },
          {
            foreignKeyName: "fijos_moneda_fkey";
            columns: ["moneda"];
            isOneToOne: false;
            referencedRelation: "monedas";
            referencedColumns: ["codigo"];
          },
          {
            foreignKeyName: "fijos_pagado_por_fkey";
            columns: ["owner_id", "pagado_por"];
            isOneToOne: false;
            referencedRelation: "personas";
            referencedColumns: ["owner_id", "id"];
          },
        ];
      };
      gastos_de_grupo: {
        Row: {
          borrado_at: string | null;
          cantidad: number;
          created_at: string;
          descripcion: string;
          es_daily: boolean;
          fecha: string;
          grupo_id: string;
          hora: string | null;
          id: string;
          mes: string;
          moneda: string;
          pagado_por: string;
          saldado_hasta: string | null;
          total: number;
          updated_at: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          borrado_at?: string | null;
          cantidad?: number;
          created_at?: string;
          descripcion: string;
          es_daily: boolean;
          fecha: string;
          grupo_id: string;
          hora?: string | null;
          id?: string;
          mes: string;
          moneda: string;
          pagado_por: string;
          saldado_hasta?: string | null;
          total: number;
          updated_at?: string;
          version?: number;
        };
        Update: {
          borrado_at?: string | null;
          cantidad?: number;
          created_at?: string;
          descripcion?: string;
          es_daily?: boolean;
          fecha?: string;
          grupo_id?: string;
          hora?: string | null;
          id?: string;
          mes?: string;
          moneda?: string;
          pagado_por?: string;
          saldado_hasta?: string | null;
          total?: number;
          updated_at?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "gastos_de_grupo_grupo_id_fkey";
            columns: ["grupo_id"];
            isOneToOne: false;
            referencedRelation: "grupos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "gastos_de_grupo_grupo_id_pagado_por_fkey";
            columns: ["grupo_id", "pagado_por"];
            isOneToOne: false;
            referencedRelation: "miembros";
            referencedColumns: ["grupo_id", "id"];
          },
          {
            foreignKeyName: "gastos_de_grupo_moneda_fkey";
            columns: ["moneda"];
            isOneToOne: false;
            referencedRelation: "monedas";
            referencedColumns: ["codigo"];
          },
        ];
      };
      grupos: {
        Row: {
          creado_por: string | null;
          created_at: string;
          desde: string;
          id: string;
          nombre: string;
        };
        ComputedFields: never;
        Insert: {
          creado_por?: string | null;
          created_at?: string;
          desde: string;
          id?: string;
          nombre: string;
        };
        Update: {
          creado_por?: string | null;
          created_at?: string;
          desde?: string;
          id?: string;
          nombre?: string;
        };
        Relationships: [];
      };
      historial_de_grupo: {
        Row: {
          categoria: string | null;
          created_at: string;
          debe: string;
          descripcion: string;
          deuda: number;
          es_pago: boolean;
          fecha: string;
          fuente: string;
          grupo_id: string;
          id: string;
          moneda: string;
          orden: number;
          pagado_por: string;
          ref: string;
          total: number;
        };
        ComputedFields: never;
        Insert: {
          categoria?: string | null;
          created_at?: string;
          debe: string;
          descripcion: string;
          deuda: number;
          es_pago?: boolean;
          fecha: string;
          fuente: string;
          grupo_id: string;
          id?: string;
          moneda: string;
          orden: number;
          pagado_por: string;
          ref: string;
          total: number;
        };
        Update: {
          categoria?: string | null;
          created_at?: string;
          debe?: string;
          descripcion?: string;
          deuda?: number;
          es_pago?: boolean;
          fecha?: string;
          fuente?: string;
          grupo_id?: string;
          id?: string;
          moneda?: string;
          orden?: number;
          pagado_por?: string;
          ref?: string;
          total?: number;
        };
        Relationships: [
          {
            foreignKeyName: "historial_de_grupo_grupo_id_debe_fkey";
            columns: ["grupo_id", "debe"];
            isOneToOne: false;
            referencedRelation: "miembros";
            referencedColumns: ["grupo_id", "id"];
          },
          {
            foreignKeyName: "historial_de_grupo_grupo_id_fkey";
            columns: ["grupo_id"];
            isOneToOne: false;
            referencedRelation: "grupos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "historial_de_grupo_grupo_id_pagado_por_fkey";
            columns: ["grupo_id", "pagado_por"];
            isOneToOne: false;
            referencedRelation: "miembros";
            referencedColumns: ["grupo_id", "id"];
          },
          {
            foreignKeyName: "historial_de_grupo_moneda_fkey";
            columns: ["moneda"];
            isOneToOne: false;
            referencedRelation: "monedas";
            referencedColumns: ["codigo"];
          },
        ];
      };
      invitaciones: {
        Row: {
          created_at: string;
          enviada_at: string | null;
          id: string;
          mail: string;
          owner_id: string;
          persona_id: string;
          token: string | null;
          usada_at: string | null;
          usuario_id: string | null;
          vence_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          enviada_at?: string | null;
          id?: string;
          mail: string;
          owner_id: string;
          persona_id: string;
          token?: string | null;
          usada_at?: string | null;
          usuario_id?: string | null;
          vence_at: string;
        };
        Update: {
          created_at?: string;
          enviada_at?: string | null;
          id?: string;
          mail?: string;
          owner_id?: string;
          persona_id?: string;
          token?: string | null;
          usada_at?: string | null;
          usuario_id?: string | null;
          vence_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "invitaciones_owner_id_persona_id_fkey";
            columns: ["owner_id", "persona_id"];
            isOneToOne: true;
            referencedRelation: "personas";
            referencedColumns: ["owner_id", "id"];
          },
        ];
      };
      medios_de_pago: {
        Row: {
          banco: string | null;
          borrado_at: string | null;
          cierre_ultimo: number | null;
          created_at: string;
          cuenta_id: string | null;
          dia_cierre: number | null;
          dia_vencimiento: number | null;
          id: string;
          nombre: string;
          orden: number;
          owner_id: string;
          tipo: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          banco?: string | null;
          borrado_at?: string | null;
          cierre_ultimo?: number | null;
          created_at?: string;
          cuenta_id?: string | null;
          dia_cierre?: number | null;
          dia_vencimiento?: number | null;
          id?: string;
          nombre: string;
          orden?: number;
          owner_id?: string;
          tipo: string;
          updated_at?: string;
        };
        Update: {
          banco?: string | null;
          borrado_at?: string | null;
          cierre_ultimo?: number | null;
          created_at?: string;
          cuenta_id?: string | null;
          dia_cierre?: number | null;
          dia_vencimiento?: number | null;
          id?: string;
          nombre?: string;
          orden?: number;
          owner_id?: string;
          tipo?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "medios_de_pago_cuenta_id_fkey";
            columns: ["owner_id", "cuenta_id"];
            isOneToOne: false;
            referencedRelation: "cuentas";
            referencedColumns: ["owner_id", "id"];
          },
        ];
      };
      miembros: {
        Row: {
          created_at: string;
          grupo_id: string;
          id: string;
          nombre: string;
          usuario_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          grupo_id: string;
          id?: string;
          nombre: string;
          usuario_id?: string | null;
        };
        Update: {
          created_at?: string;
          grupo_id?: string;
          id?: string;
          nombre?: string;
          usuario_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "miembros_grupo_id_fkey";
            columns: ["grupo_id"];
            isOneToOne: false;
            referencedRelation: "grupos";
            referencedColumns: ["id"];
          },
        ];
      };
      mis_pagos_de_grupo: {
        Row: {
          created_at: string;
          medio_id: string | null;
          nota: string | null;
          owner_id: string;
          pago_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          medio_id?: string | null;
          nota?: string | null;
          owner_id?: string;
          pago_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          medio_id?: string | null;
          nota?: string | null;
          owner_id?: string;
          pago_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "mis_pagos_de_grupo_owner_id_medio_id_fkey";
            columns: ["owner_id", "medio_id"];
            isOneToOne: false;
            referencedRelation: "medios_de_pago";
            referencedColumns: ["owner_id", "id"];
          },
          {
            foreignKeyName: "mis_pagos_de_grupo_pago_id_fkey";
            columns: ["pago_id"];
            isOneToOne: false;
            referencedRelation: "pagos_de_grupo";
            referencedColumns: ["id"];
          },
        ];
      };
      monedas: {
        Row: {
          codigo: string;
          decimales: number;
          es_cripto: boolean;
          nombre: string;
        };
        ComputedFields: never;
        Insert: {
          codigo: string;
          decimales: number;
          es_cripto?: boolean;
          nombre: string;
        };
        Update: {
          codigo?: string;
          decimales?: number;
          es_cripto?: boolean;
          nombre?: string;
        };
        Relationships: [];
      };
      movimientos: {
        Row: {
          canal: string | null;
          created_at: string;
          descripcion: string;
          es_daily: boolean;
          estado: string;
          fecha: string;
          gasto_id: string | null;
          hora: string | null;
          id: string;
          medio_id: string | null;
          mes_impacto: string;
          mi_parte: number | null;
          moneda: string;
          monto: number;
          nota: string | null;
          operacion_id: string | null;
          origen: string;
          origen_ref: string | null;
          owner_id: string;
          pagado_por: string | null;
          reparto: string;
          reparto_con: string[];
          solo_mio: number | null;
          tipo: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          canal?: string | null;
          created_at?: string;
          descripcion: string;
          es_daily?: boolean;
          estado?: string;
          fecha: string;
          gasto_id?: string | null;
          hora?: string | null;
          id?: string;
          medio_id?: string | null;
          mes_impacto: string;
          mi_parte?: number | null;
          moneda?: string;
          monto: number;
          nota?: string | null;
          operacion_id?: string | null;
          origen?: string;
          origen_ref?: string | null;
          owner_id?: string;
          pagado_por?: string | null;
          reparto?: string;
          reparto_con?: string[];
          solo_mio?: number | null;
          tipo: string;
          updated_at?: string;
        };
        Update: {
          canal?: string | null;
          created_at?: string;
          descripcion?: string;
          es_daily?: boolean;
          estado?: string;
          fecha?: string;
          gasto_id?: string | null;
          hora?: string | null;
          id?: string;
          medio_id?: string | null;
          mes_impacto?: string;
          mi_parte?: number | null;
          moneda?: string;
          monto?: number;
          nota?: string | null;
          operacion_id?: string | null;
          origen?: string;
          origen_ref?: string | null;
          owner_id?: string;
          pagado_por?: string | null;
          reparto?: string;
          reparto_con?: string[];
          solo_mio?: number | null;
          tipo?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "movimientos_gasto_id_fkey";
            columns: ["gasto_id"];
            isOneToOne: false;
            referencedRelation: "gastos_de_grupo";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "movimientos_medio_id_fkey";
            columns: ["owner_id", "medio_id"];
            isOneToOne: false;
            referencedRelation: "medios_de_pago";
            referencedColumns: ["owner_id", "id"];
          },
          {
            foreignKeyName: "movimientos_moneda_fkey";
            columns: ["moneda"];
            isOneToOne: false;
            referencedRelation: "monedas";
            referencedColumns: ["codigo"];
          },
          {
            foreignKeyName: "movimientos_operacion_id_fkey";
            columns: ["owner_id", "operacion_id"];
            isOneToOne: false;
            referencedRelation: "operaciones";
            referencedColumns: ["owner_id", "id"];
          },
          {
            foreignKeyName: "movimientos_pagado_por_fkey";
            columns: ["owner_id", "pagado_por"];
            isOneToOne: false;
            referencedRelation: "personas";
            referencedColumns: ["owner_id", "id"];
          },
        ];
      };
      mp_reglas: {
        Row: {
          actualiza_monto: boolean;
          clave: string;
          created_at: string;
          fijo_id: string | null;
          id: string;
          ignorar: boolean;
          nombre: string | null;
          owner_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          actualiza_monto?: boolean;
          clave: string;
          created_at?: string;
          fijo_id?: string | null;
          id?: string;
          ignorar?: boolean;
          nombre?: string | null;
          owner_id?: string;
          updated_at?: string;
        };
        Update: {
          actualiza_monto?: boolean;
          clave?: string;
          created_at?: string;
          fijo_id?: string | null;
          id?: string;
          ignorar?: boolean;
          nombre?: string | null;
          owner_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "mp_reglas_fijo_id_fkey";
            columns: ["owner_id", "fijo_id"];
            isOneToOne: false;
            referencedRelation: "fijos";
            referencedColumns: ["owner_id", "id"];
          },
        ];
      };
      operaciones: {
        Row: {
          activo_id: string | null;
          cantidad: number | null;
          cantidad_destino: number | null;
          comision: number | null;
          created_at: string;
          fecha: string;
          id: string;
          medio_id: string | null;
          moneda: string;
          monto: number;
          nota: string | null;
          origen: string;
          origen_ref: string | null;
          owner_id: string;
          parte_de: string | null;
          plataforma_destino_id: string | null;
          plataforma_id: string;
          tipo: string;
          tipo_cambio: number | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          activo_id?: string | null;
          cantidad?: number | null;
          cantidad_destino?: number | null;
          comision?: number | null;
          created_at?: string;
          fecha: string;
          id?: string;
          medio_id?: string | null;
          moneda: string;
          monto: number;
          nota?: string | null;
          origen?: string;
          origen_ref?: string | null;
          owner_id?: string;
          parte_de?: string | null;
          plataforma_destino_id?: string | null;
          plataforma_id: string;
          tipo: string;
          tipo_cambio?: number | null;
          updated_at?: string;
        };
        Update: {
          activo_id?: string | null;
          cantidad?: number | null;
          cantidad_destino?: number | null;
          comision?: number | null;
          created_at?: string;
          fecha?: string;
          id?: string;
          medio_id?: string | null;
          moneda?: string;
          monto?: number;
          nota?: string | null;
          origen?: string;
          origen_ref?: string | null;
          owner_id?: string;
          parte_de?: string | null;
          plataforma_destino_id?: string | null;
          plataforma_id?: string;
          tipo?: string;
          tipo_cambio?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "operaciones_activo_id_fkey";
            columns: ["activo_id"];
            isOneToOne: false;
            referencedRelation: "activos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "operaciones_medio_id_fkey";
            columns: ["owner_id", "medio_id"];
            isOneToOne: false;
            referencedRelation: "medios_de_pago";
            referencedColumns: ["owner_id", "id"];
          },
          {
            foreignKeyName: "operaciones_moneda_fkey";
            columns: ["moneda"];
            isOneToOne: false;
            referencedRelation: "monedas";
            referencedColumns: ["codigo"];
          },
          {
            foreignKeyName: "operaciones_parte_de_fkey";
            columns: ["owner_id", "parte_de"];
            isOneToOne: false;
            referencedRelation: "operaciones";
            referencedColumns: ["owner_id", "id"];
          },
          {
            foreignKeyName: "operaciones_plataforma_destino_id_fkey";
            columns: ["owner_id", "plataforma_destino_id"];
            isOneToOne: false;
            referencedRelation: "plataformas";
            referencedColumns: ["owner_id", "id"];
          },
          {
            foreignKeyName: "operaciones_plataforma_id_fkey";
            columns: ["owner_id", "plataforma_id"];
            isOneToOne: false;
            referencedRelation: "plataformas";
            referencedColumns: ["owner_id", "id"];
          },
        ];
      };
      pagos_de_grupo: {
        Row: {
          a: string;
          borrado_at: string | null;
          created_at: string;
          de: string;
          fecha: string;
          grupo_id: string;
          id: string;
          moneda: string;
          monto: number;
          updated_at: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          a: string;
          borrado_at?: string | null;
          created_at?: string;
          de: string;
          fecha: string;
          grupo_id: string;
          id?: string;
          moneda: string;
          monto: number;
          updated_at?: string;
          version?: number;
        };
        Update: {
          a?: string;
          borrado_at?: string | null;
          created_at?: string;
          de?: string;
          fecha?: string;
          grupo_id?: string;
          id?: string;
          moneda?: string;
          monto?: number;
          updated_at?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "pagos_de_grupo_grupo_id_a_fkey";
            columns: ["grupo_id", "a"];
            isOneToOne: false;
            referencedRelation: "miembros";
            referencedColumns: ["grupo_id", "id"];
          },
          {
            foreignKeyName: "pagos_de_grupo_grupo_id_de_fkey";
            columns: ["grupo_id", "de"];
            isOneToOne: false;
            referencedRelation: "miembros";
            referencedColumns: ["grupo_id", "id"];
          },
          {
            foreignKeyName: "pagos_de_grupo_grupo_id_fkey";
            columns: ["grupo_id"];
            isOneToOne: false;
            referencedRelation: "grupos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pagos_de_grupo_moneda_fkey";
            columns: ["moneda"];
            isOneToOne: false;
            referencedRelation: "monedas";
            referencedColumns: ["codigo"];
          },
        ];
      };
      pagos_entre_personas: {
        Row: {
          created_at: string;
          fecha: string;
          id: string;
          medio_id: string | null;
          moneda: string;
          monto: number;
          nota: string | null;
          origen: string;
          origen_ref: string | null;
          owner_id: string;
          persona_id: string;
          sentido: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          fecha: string;
          id?: string;
          medio_id?: string | null;
          moneda?: string;
          monto: number;
          nota?: string | null;
          origen?: string;
          origen_ref?: string | null;
          owner_id?: string;
          persona_id: string;
          sentido: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          fecha?: string;
          id?: string;
          medio_id?: string | null;
          moneda?: string;
          monto?: number;
          nota?: string | null;
          origen?: string;
          origen_ref?: string | null;
          owner_id?: string;
          persona_id?: string;
          sentido?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pagos_entre_personas_medio_id_fkey";
            columns: ["owner_id", "medio_id"];
            isOneToOne: false;
            referencedRelation: "medios_de_pago";
            referencedColumns: ["owner_id", "id"];
          },
          {
            foreignKeyName: "pagos_entre_personas_moneda_fkey";
            columns: ["moneda"];
            isOneToOne: false;
            referencedRelation: "monedas";
            referencedColumns: ["codigo"];
          },
          {
            foreignKeyName: "pagos_entre_personas_persona_id_fkey";
            columns: ["owner_id", "persona_id"];
            isOneToOne: false;
            referencedRelation: "personas";
            referencedColumns: ["owner_id", "id"];
          },
        ];
      };
      pagos_mp: {
        Row: {
          clave: string;
          created_at: string;
          fecha: string;
          fijo_id: string | null;
          id: string;
          mes: string | null;
          moneda: string;
          monto: number;
          owner_id: string;
          repetido_de: string | null;
          repetido_del_pago: string | null;
          resultado: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          clave: string;
          created_at?: string;
          fecha: string;
          fijo_id?: string | null;
          id: string;
          mes?: string | null;
          moneda?: string;
          monto: number;
          owner_id?: string;
          repetido_de?: string | null;
          repetido_del_pago?: string | null;
          resultado: string;
          updated_at?: string;
        };
        Update: {
          clave?: string;
          created_at?: string;
          fecha?: string;
          fijo_id?: string | null;
          id?: string;
          mes?: string | null;
          moneda?: string;
          monto?: number;
          owner_id?: string;
          repetido_de?: string | null;
          repetido_del_pago?: string | null;
          resultado?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pagos_mp_fijo_id_fkey";
            columns: ["owner_id", "fijo_id"];
            isOneToOne: false;
            referencedRelation: "fijos";
            referencedColumns: ["owner_id", "id"];
          },
          {
            foreignKeyName: "pagos_mp_moneda_fkey";
            columns: ["moneda"];
            isOneToOne: false;
            referencedRelation: "monedas";
            referencedColumns: ["codigo"];
          },
        ];
      };
      papelera: {
        Row: {
          borrada_at: string;
          fila: NonNullable<Json>;
          fila_id: string;
          owner_id: string;
          tabla: string;
        };
        ComputedFields: never;
        Insert: {
          borrada_at?: string;
          fila: NonNullable<Json>;
          fila_id: string;
          owner_id: string;
          tabla: string;
        };
        Update: {
          borrada_at?: string;
          fila?: NonNullable<Json>;
          fila_id?: string;
          owner_id?: string;
          tabla?: string;
        };
        Relationships: [];
      };
      partes: {
        Row: {
          gasto_id: string;
          grupo_id: string;
          miembro_id: string;
          monto: number;
          solo: number | null;
        };
        ComputedFields: never;
        Insert: {
          gasto_id: string;
          grupo_id: string;
          miembro_id: string;
          monto: number;
          solo?: number | null;
        };
        Update: {
          gasto_id?: string;
          grupo_id?: string;
          miembro_id?: string;
          monto?: number;
          solo?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "partes_grupo_id_gasto_id_fkey";
            columns: ["grupo_id", "gasto_id"];
            isOneToOne: false;
            referencedRelation: "gastos_de_grupo";
            referencedColumns: ["grupo_id", "id"];
          },
          {
            foreignKeyName: "partes_grupo_id_miembro_id_fkey";
            columns: ["grupo_id", "miembro_id"];
            isOneToOne: false;
            referencedRelation: "miembros";
            referencedColumns: ["grupo_id", "id"];
          },
        ];
      };
      perfiles: {
        Row: {
          created_at: string;
          id: string;
          moneda_vista: string;
          monotributo_categoria: string | null;
          nombre: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id: string;
          moneda_vista?: string;
          monotributo_categoria?: string | null;
          nombre?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          moneda_vista?: string;
          monotributo_categoria?: string | null;
          nombre?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "perfiles_moneda_vista_fkey";
            columns: ["moneda_vista"];
            isOneToOne: false;
            referencedRelation: "monedas";
            referencedColumns: ["codigo"];
          },
        ];
      };
      personas: {
        Row: {
          borrada_at: string | null;
          boton_rapido: boolean;
          created_at: string;
          cuenta: string | null;
          daily_suma_a_cuenta: boolean;
          id: string;
          nombre: string;
          orden: number;
          origen: string;
          origen_ref: string | null;
          owner_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          borrada_at?: string | null;
          boton_rapido?: boolean;
          created_at?: string;
          cuenta?: string | null;
          daily_suma_a_cuenta?: boolean;
          id?: string;
          nombre: string;
          orden?: number;
          origen?: string;
          origen_ref?: string | null;
          owner_id?: string;
          updated_at?: string;
        };
        Update: {
          borrada_at?: string | null;
          boton_rapido?: boolean;
          created_at?: string;
          cuenta?: string | null;
          daily_suma_a_cuenta?: boolean;
          id?: string;
          nombre?: string;
          orden?: number;
          origen?: string;
          origen_ref?: string | null;
          owner_id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      planes_de_cuotas: {
        Row: {
          antes_hasta: string | null;
          canal: string | null;
          cantidad: number;
          created_at: string;
          descripcion: string;
          fecha_compra: string;
          gasto_id: string | null;
          id: string;
          medio_id: string | null;
          mi_parte: number | null;
          moneda: string;
          nota: string | null;
          origen: string;
          origen_ref: string | null;
          owner_id: string;
          pagado_por: string | null;
          primer_mes: string;
          reparto: string;
          reparto_con: string[];
          total: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          antes_hasta?: string | null;
          canal?: string | null;
          cantidad: number;
          created_at?: string;
          descripcion: string;
          fecha_compra: string;
          gasto_id?: string | null;
          id?: string;
          medio_id?: string | null;
          mi_parte?: number | null;
          moneda?: string;
          nota?: string | null;
          origen?: string;
          origen_ref?: string | null;
          owner_id?: string;
          pagado_por?: string | null;
          primer_mes: string;
          reparto?: string;
          reparto_con?: string[];
          total: number;
          updated_at?: string;
        };
        Update: {
          antes_hasta?: string | null;
          canal?: string | null;
          cantidad?: number;
          created_at?: string;
          descripcion?: string;
          fecha_compra?: string;
          gasto_id?: string | null;
          id?: string;
          medio_id?: string | null;
          mi_parte?: number | null;
          moneda?: string;
          nota?: string | null;
          origen?: string;
          origen_ref?: string | null;
          owner_id?: string;
          pagado_por?: string | null;
          primer_mes?: string;
          reparto?: string;
          reparto_con?: string[];
          total?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "planes_de_cuotas_gasto_id_fkey";
            columns: ["gasto_id"];
            isOneToOne: false;
            referencedRelation: "gastos_de_grupo";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "planes_de_cuotas_medio_id_fkey";
            columns: ["owner_id", "medio_id"];
            isOneToOne: false;
            referencedRelation: "medios_de_pago";
            referencedColumns: ["owner_id", "id"];
          },
          {
            foreignKeyName: "planes_de_cuotas_moneda_fkey";
            columns: ["moneda"];
            isOneToOne: false;
            referencedRelation: "monedas";
            referencedColumns: ["codigo"];
          },
          {
            foreignKeyName: "planes_de_cuotas_pagado_por_fkey";
            columns: ["owner_id", "pagado_por"];
            isOneToOne: false;
            referencedRelation: "personas";
            referencedColumns: ["owner_id", "id"];
          },
        ];
      };
      plataformas: {
        Row: {
          borrada_at: string | null;
          created_at: string;
          id: string;
          nombre: string;
          orden: number;
          owner_id: string;
          tipo: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          borrada_at?: string | null;
          created_at?: string;
          id?: string;
          nombre: string;
          orden?: number;
          owner_id?: string;
          tipo: string;
          updated_at?: string;
        };
        Update: {
          borrada_at?: string | null;
          created_at?: string;
          id?: string;
          nombre?: string;
          orden?: number;
          owner_id?: string;
          tipo?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      plazos_fijos: {
        Row: {
          activo_id: string;
          cantidad: number;
          created_at: string;
          desde: string;
          hasta: string;
          id: string;
          nota: string | null;
          origen: string;
          origen_ref: string | null;
          owner_id: string;
          paga_en_id: string | null;
          plataforma_id: string;
          tasa: number | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          activo_id: string;
          cantidad: number;
          created_at?: string;
          desde: string;
          hasta: string;
          id?: string;
          nota?: string | null;
          origen?: string;
          origen_ref?: string | null;
          owner_id?: string;
          paga_en_id?: string | null;
          plataforma_id: string;
          tasa?: number | null;
          updated_at?: string;
        };
        Update: {
          activo_id?: string;
          cantidad?: number;
          created_at?: string;
          desde?: string;
          hasta?: string;
          id?: string;
          nota?: string | null;
          origen?: string;
          origen_ref?: string | null;
          owner_id?: string;
          paga_en_id?: string | null;
          plataforma_id?: string;
          tasa?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "plazos_fijos_activo_id_fkey";
            columns: ["activo_id"];
            isOneToOne: false;
            referencedRelation: "activos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "plazos_fijos_paga_en_id_fkey";
            columns: ["paga_en_id"];
            isOneToOne: false;
            referencedRelation: "activos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "plazos_fijos_plataforma_id_fkey";
            columns: ["owner_id", "plataforma_id"];
            isOneToOne: false;
            referencedRelation: "plataformas";
            referencedColumns: ["owner_id", "id"];
          },
        ];
      };
      precios: {
        Row: {
          activo_id: string;
          actualizada_at: string;
          fecha: string;
          fuente: string;
          moneda: string;
          precio: number;
        };
        ComputedFields: never;
        Insert: {
          activo_id: string;
          actualizada_at?: string;
          fecha: string;
          fuente: string;
          moneda: string;
          precio: number;
        };
        Update: {
          activo_id?: string;
          actualizada_at?: string;
          fecha?: string;
          fuente?: string;
          moneda?: string;
          precio?: number;
        };
        Relationships: [
          {
            foreignKeyName: "precios_activo_id_fkey";
            columns: ["activo_id"];
            isOneToOne: false;
            referencedRelation: "activos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "precios_moneda_fkey";
            columns: ["moneda"];
            isOneToOne: false;
            referencedRelation: "monedas";
            referencedColumns: ["codigo"];
          },
        ];
      };
      preferencias_de_avisos: {
        Row: {
          cambios: boolean;
          created_at: string;
          gastos: boolean;
          montos: boolean;
          owner_id: string;
          pagos: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          cambios?: boolean;
          created_at?: string;
          gastos?: boolean;
          montos?: boolean;
          owner_id?: string;
          pagos?: boolean;
          updated_at?: string;
        };
        Update: {
          cambios?: boolean;
          created_at?: string;
          gastos?: boolean;
          montos?: boolean;
          owner_id?: string;
          pagos?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      procesos: {
        Row: {
          fallas: string[];
          nombre: string;
          ultima_at: string;
          ultima_ok_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          fallas?: string[];
          nombre: string;
          ultima_at: string;
          ultima_ok_at?: string | null;
        };
        Update: {
          fallas?: string[];
          nombre?: string;
          ultima_at?: string;
          ultima_ok_at?: string | null;
        };
        Relationships: [];
      };
      saldos: {
        Row: {
          created_at: string;
          cuenta_id: string;
          fecha: string;
          id: string;
          monto: number;
          owner_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          cuenta_id: string;
          fecha: string;
          id?: string;
          monto: number;
          owner_id?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          cuenta_id?: string;
          fecha?: string;
          id?: string;
          monto?: number;
          owner_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "saldos_cuenta_id_fkey";
            columns: ["owner_id", "cuenta_id"];
            isOneToOne: false;
            referencedRelation: "cuentas";
            referencedColumns: ["owner_id", "id"];
          },
        ];
      };
      sincronizaciones: {
        Row: {
          al_dia_at: string | null;
          avisos: string[];
          origen: string;
          owner_id: string;
        };
        ComputedFields: never;
        Insert: {
          al_dia_at?: string | null;
          avisos?: string[];
          origen: string;
          owner_id: string;
        };
        Update: {
          al_dia_at?: string | null;
          avisos?: string[];
          origen?: string;
          owner_id?: string;
        };
        Relationships: [];
      };
      uso: {
        Row: {
          dia: string;
          dispositivo: string;
          owner_id: string;
          pantalla: string;
          ultima_at: string;
          veces: number;
        };
        ComputedFields: never;
        Insert: {
          dia: string;
          dispositivo: string;
          owner_id: string;
          pantalla: string;
          ultima_at?: string;
          veces?: number;
        };
        Update: {
          dia?: string;
          dispositivo?: string;
          owner_id?: string;
          pantalla?: string;
          ultima_at?: string;
          veces?: number;
        };
        Relationships: [];
      };
    };
    Views: {
      precios_mensuales: {
        Row: {
          activo_id: string;
          actualizada_at: string;
          fecha: string;
          fuente: string;
          moneda: string;
          precio: number;
        };
        ComputedFields: never;
        Relationships: [];
      };
    };
    Functions: {
      aceptada_at: { Args: { p_de: string }; Returns: string };
      admin_abrir: { Args: { p_de: string }; Returns: undefined };
      admin_activos: {
        Args: Record<PropertyKey, never>;
        Returns: {
          activos: number;
          dia: string;
        }[];
      };
      admin_base: {
        Args: Record<PropertyKey, never>;
        Returns: {
          bytes: number;
          filas: number;
          tabla: string;
        }[];
      };
      admin_cargas: {
        Args: Record<PropertyKey, never>;
        Returns: {
          cargados: number;
          en_30_dias: number;
          mes: string;
          origen: string;
        }[];
      };
      admin_cierres_de_tarjeta: {
        Args: { p_de: string };
        Returns: {
          cierre: string;
          created_at: string;
          medio_id: string;
          mes: string;
          owner_id: string;
          updated_at: string;
          vencimiento: string | null;
        }[];
        SetofOptions: {
          from: "*";
          to: "cierres_de_tarjeta";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      admin_cuentas: {
        Args: { p_de: string };
        Returns: {
          borrada_at: string | null;
          created_at: string;
          id: string;
          moneda: string;
          nombre: string;
          orden: number;
          owner_id: string;
          tipo: string;
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "cuentas";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      admin_facturas: {
        Args: { p_de: string };
        Returns: {
          cliente_id: string;
          created_at: string;
          cuit: string | null;
          descripcion: string | null;
          fecha: string;
          fecha_cobro: string | null;
          id: string;
          impuestos: number;
          medio_id: string | null;
          moneda: string;
          monto: number;
          nota: string | null;
          numero: number;
          origen: string;
          origen_ref: string | null;
          owner_id: string;
          razon_social: string | null;
          tipo: string;
          tipo_cambio: number | null;
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "facturas";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      admin_fijo_montos: {
        Args: { p_de: string };
        Returns: {
          created_at: string;
          fijo_id: string;
          id: string;
          mes: string;
          monto: number;
          owner_id: string;
          solo_ese_mes: boolean;
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "fijo_montos";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      admin_fijos: {
        Args: { p_de: string };
        Returns: {
          canal: string | null;
          created_at: string;
          descripcion: string;
          desde: string;
          dia_pago: number | null;
          grupo: string | null;
          hasta: string | null;
          id: string;
          medio_id: string | null;
          meses: number[] | null;
          moneda: string;
          orden: number;
          origen: string;
          origen_ref: string | null;
          owner_id: string;
          pagado_por: string | null;
          reparto: string;
          reparto_con: string[];
          suma_pagos: boolean;
          tipo: string;
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "fijos";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      admin_medios_de_pago: {
        Args: { p_de: string };
        Returns: {
          banco: string | null;
          borrado_at: string | null;
          cierre_ultimo: number | null;
          created_at: string;
          cuenta_id: string | null;
          dia_cierre: number | null;
          dia_vencimiento: number | null;
          id: string;
          nombre: string;
          orden: number;
          owner_id: string;
          tipo: string;
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "medios_de_pago";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      admin_movimientos: {
        Args: { p_de: string };
        Returns: {
          canal: string | null;
          created_at: string;
          descripcion: string;
          es_daily: boolean;
          estado: string;
          fecha: string;
          gasto_id: string | null;
          hora: string | null;
          id: string;
          medio_id: string | null;
          mes_impacto: string;
          mi_parte: number | null;
          moneda: string;
          monto: number;
          nota: string | null;
          operacion_id: string | null;
          origen: string;
          origen_ref: string | null;
          owner_id: string;
          pagado_por: string | null;
          reparto: string;
          reparto_con: string[];
          solo_mio: number | null;
          tipo: string;
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "movimientos";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      admin_operaciones: {
        Args: { p_de: string };
        Returns: {
          activo_id: string | null;
          cantidad: number | null;
          cantidad_destino: number | null;
          comision: number | null;
          created_at: string;
          fecha: string;
          id: string;
          medio_id: string | null;
          moneda: string;
          monto: number;
          nota: string | null;
          origen: string;
          origen_ref: string | null;
          owner_id: string;
          parte_de: string | null;
          plataforma_destino_id: string | null;
          plataforma_id: string;
          tipo: string;
          tipo_cambio: number | null;
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "operaciones";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      admin_pantallas: {
        Args: { p_de?: string };
        Returns: {
          pantalla: string;
          personas: number;
          telefono: number;
          veces: number;
        }[];
      };
      admin_personas: {
        Args: { p_de: string };
        Returns: {
          borrada_at: string | null;
          boton_rapido: boolean;
          created_at: string;
          cuenta: string | null;
          daily_suma_a_cuenta: boolean;
          id: string;
          nombre: string;
          orden: number;
          origen: string;
          origen_ref: string | null;
          owner_id: string;
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "personas";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      admin_planes_de_cuotas: {
        Args: { p_de: string };
        Returns: {
          antes_hasta: string | null;
          canal: string | null;
          cantidad: number;
          created_at: string;
          descripcion: string;
          fecha_compra: string;
          gasto_id: string | null;
          id: string;
          medio_id: string | null;
          mi_parte: number | null;
          moneda: string;
          nota: string | null;
          origen: string;
          origen_ref: string | null;
          owner_id: string;
          pagado_por: string | null;
          primer_mes: string;
          reparto: string;
          reparto_con: string[];
          total: number;
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "planes_de_cuotas";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      admin_plataformas: {
        Args: { p_de: string };
        Returns: {
          borrada_at: string | null;
          created_at: string;
          id: string;
          nombre: string;
          orden: number;
          owner_id: string;
          tipo: string;
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "plataformas";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      admin_resumen: {
        Args: Record<PropertyKey, never>;
        Returns: {
          activos_7_dias: number;
          activos_hoy: number;
          activos_mes: number;
          activos_mes_anterior: number;
          movimientos_30_dias: number;
          uso_desde: string;
          usuarios: number;
        }[];
      };
      admin_saldos: {
        Args: { p_de: string };
        Returns: {
          created_at: string;
          cuenta_id: string;
          fecha: string;
          id: string;
          monto: number;
          owner_id: string;
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "saldos";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      admin_tareas: {
        Args: Record<PropertyKey, never>;
        Returns: {
          fallas: string[];
          nombre: string;
          ultima_at: string;
          ultima_ok_at: string;
        }[];
      };
      admin_usuarios: {
        Args: Record<PropertyKey, never>;
        Returns: {
          aceptada_at: string;
          alta: string;
          conexiones: string[];
          dias_activos: number;
          id: string;
          mail: string;
          mail_sin_leer_at: string;
          mail_ultimo_at: string;
          mails_leidos: number;
          mails_sin_leer: number;
          movimientos: number;
          nombre: string;
          ultima_at: string;
          ultimo_dispositivo: string;
        }[];
      };
      anotar_notificacion: { Args: { p_falla?: string }; Returns: boolean };
      borrar_gasto: {
        Args: { p_id: string; p_version: number };
        Returns: number;
      };
      borrar_pago: {
        Args: { p_id: string; p_version: number };
        Returns: number;
      };
      crear_grupo: {
        Args: { p_desde: string; p_nombre: string; p_persona: string };
        Returns: string;
      };
      entrar_al_grupo: { Args: { p_grupo: string }; Returns: string };
      exigir_acceso: { Args: { p_de: string }; Returns: undefined };
      exigir_admin: { Args: Record<PropertyKey, never>; Returns: undefined };
      ficha_de: { Args: { p_de: string; p_miembro: string }; Returns: string };
      guardar_dispositivo: {
        Args: {
          p_auth: string;
          p_endpoint: string;
          p_nombre: string;
          p_p256dh: string;
          p_reemplaza?: string;
        };
        Returns: string;
      };
      guardar_gasto: {
        Args: {
          p_canal?: string;
          p_cantidad?: number;
          p_descripcion: string;
          p_es_daily: boolean;
          p_fecha: string;
          p_grupo: string;
          p_hora: string;
          p_id: string;
          p_medio?: string;
          p_mes: string;
          p_moneda: string;
          p_movimiento?: string;
          p_nota?: string;
          p_pagado_por: string;
          p_partes: Json;
          p_repetido?: boolean;
          p_total: number;
          p_version: number;
        };
        Returns: number;
      };
      guardar_pago: {
        Args: {
          p_a: string;
          p_de: string;
          p_fecha: string;
          p_grupo: string;
          p_id: string;
          p_medio?: string;
          p_moneda: string;
          p_monto: number;
          p_nota?: string;
          p_version: number;
        };
        Returns: number;
      };
      importe_valido: {
        Args: { p_moneda: string; p_monto: number };
        Returns: boolean;
      };
      ligar_pago: {
        Args: { p_gasto: string; p_movimiento: string };
        Returns: undefined;
      };
      llego_solo: {
        Args: { p_de: string; p_fila: string; p_origen: string };
        Returns: boolean;
      };
      lo_compartido: { Args: { p_gasto: string }; Returns: Json };
      lo_del_pago: { Args: { p_pago: string }; Returns: Json };
      mis_grupos: { Args: Record<PropertyKey, never>; Returns: string[] };
      mudar_fila: {
        Args: { p_a_cuotas: boolean; p_de: string; p_gasto: string };
        Returns: undefined;
      };
      quitar_gasto: {
        Args: { p_id: string; p_sacar: boolean; p_version: number };
        Returns: number;
      };
      registrar_uso: {
        Args: { p_dispositivo: string; p_pantalla: string };
        Returns: undefined;
      };
      restaurar: { Args: { p_id: string; p_tabla: string }; Returns: undefined };
      restaurar_gasto: { Args: { p_id: string }; Returns: number };
      restaurar_pago: { Args: { p_id: string }; Returns: number };
      sacar_del_grupo: {
        Args: { p_id: string; p_version: number };
        Returns: number;
      };
      sincronizar_gasto: {
        Args: { p_gasto: string; p_mio?: string };
        Returns: undefined;
      };
      soltar_filas: {
        Args: { p_gasto: string; p_sacar: boolean };
        Returns: undefined;
      };
      soy_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      sumar_pago: {
        Args: {
          p_clave: string;
          p_fecha: string;
          p_fijo: string;
          p_id: string;
          p_mes: string;
          p_moneda: string;
          p_monto: number;
          p_owner: string;
        };
        Returns: boolean;
      };
      tomar_avisos: { Args: { p_actividad: string }; Returns: Json };
      version_de_aceptacion: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
